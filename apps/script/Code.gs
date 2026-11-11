/**
 * Intake Google Form adapter.
 * Bind this project to the Form (Extensions → Apps Script), paste this file as Code.gs,
 * set Script Properties, then run installFormSubmitTrigger once.
 *
 * Script Properties (Project Settings → Script properties):
 *   INGEST_URL               https://us-central1-bms-task-mgt.cloudfunctions.net/ingestFormSubmission
 *   FORM_INGESTION_SECRET    same value as Cloud Functions FORM_INGESTION_SECRET
 *
 * This script does not store Zapier URLs, Cloudinary secrets, or Firestore credentials.
 */

function onFormSubmit(e) {
  var config = readConfig_();
  var response = e && e.response;
  var responseId =
    (response && response.getId && response.getId()) ||
    Utilities.getUuid();
  var submittedAt = new Date();
  if (response && response.getTimestamp) {
    submittedAt = response.getTimestamp() || submittedAt;
  }

  var answers = collectAnswers_(e);
  var respondentEmail = respondentEmail_(response, answers);
  var description = asText_(findAnswer_(answers, ['describe the improvement', 'improvement description', 'describe']));
  var department = asText_(findAnswer_(answers, ['department']));
  var countries = asList_(findAnswer_(answers, ['countries', 'country', 'benefiting']));
  var fields = {
    requestType: asText_(findAnswer_(answers, ['type of improvement', 'improvement type', 'request type'])),
    systems: asList_(findAnswer_(answers, ['systems are involved', 'systems involved', 'which systems'])),
    description: description,
    department: department,
    countries: countries,
    requesterEmail: respondentEmail,
    priority: asText_(findAnswer_(answers, ['priority'])),
    status: asText_(findAnswer_(answers, ['status'])),
    submittedAssignee: asText_(findAnswer_(answers, ['assign to', 'assigned to'])),
    timeRequirementDays: asText_(findAnswer_(answers, ['time requirement'])),
    'Describe the improvement needed': description,
    'Which department will this benefit mostly?': department,
    'Which Countries would the request be benefiting?': countries,
  };

  var body = {
    sourceResponseId: responseId,
    source: 'google_form',
    submittedAt: submittedAt.toISOString(),
    requesterEmail: respondentEmail,
    fields: fields,
    questionTitles: Object.keys(answers),
  };

  var result = postWithRetry_(config.url, config.secret, body);
  console.log(
    JSON.stringify({
      ok: true,
      sourceResponseId: responseId,
      status: result.code,
      captured: {
        description: Boolean(description),
        department: Boolean(department),
        countries: countries.length,
        requesterEmail: Boolean(respondentEmail),
      },
      questionTitles: Object.keys(answers),
    })
  );
}

/**
 * Item responses keep paragraph text and checkbox answers intact.
 * namedValues splits answers on commas, which drops the rest of a description
 * and shifts the department and country answers that follow it.
 */
function collectAnswers_(e) {
  var answers = {};
  var response = e && e.response;
  if (response && response.getItemResponses) {
    var items = response.getItemResponses();
    for (var i = 0; i < items.length; i++) {
      var title = normalizeTitle_(items[i].getItem().getTitle());
      if (!title) continue;
      answers[title] = items[i].getResponse();
    }
  }
  var named = (e && e.namedValues) || {};
  Object.keys(named).forEach(function (key) {
    var title = normalizeTitle_(key);
    if (!title) return;
    if (answers[title] == null || answers[title] === '') answers[title] = named[key];
  });
  return answers;
}

/**
 * The form setting "Collect email addresses" stores the address on the
 * response. It is not a question, so getItemResponses() does not include it.
 */
function respondentEmail_(response, answers) {
  var fromResponse = '';
  if (response && response.getRespondentEmail) {
    fromResponse = String(response.getRespondentEmail() || '').trim().toLowerCase();
  }
  if (fromResponse) return fromResponse;
  return asText_(findAnswer_(answers, ['email address', 'respondent email'])).toLowerCase();
}

function findAnswer_(answers, hints) {
  var keys = Object.keys(answers);
  for (var h = 0; h < hints.length; h++) {
    for (var i = 0; i < keys.length; i++) {
      if (keys[i].toLowerCase().indexOf(hints[h]) !== -1) return answers[keys[i]];
    }
  }
  return '';
}

function normalizeTitle_(title) {
  return String(title || '').replace(/\s+/g, ' ').trim();
}

function asText_(value) {
  if (Array.isArray(value)) {
    return value
      .map(function (part) { return String(part || '').trim(); })
      .filter(Boolean)
      .join(', ');
  }
  return value == null ? '' : String(value).trim();
}

function asList_(value) {
  if (Array.isArray(value)) {
    return value
      .map(function (part) { return String(part || '').trim(); })
      .filter(Boolean);
  }
  if (value == null || String(value).trim() === '') return [];
  return String(value)
    .split(',')
    .map(function (part) { return part.trim(); })
    .filter(Boolean);
}

/** Run once from the script editor after the project is bound to the Form. */
function installFormSubmitTrigger() {
  var form = FormApp.getActiveForm();
  if (!form) {
    throw new Error('Open this script from the Google Form (Extensions → Apps Script).');
  }
  var existing = ScriptApp.getProjectTriggers();
  for (var i = 0; i < existing.length; i++) {
    if (existing[i].getHandlerFunction() === 'onFormSubmit') {
      ScriptApp.deleteTrigger(existing[i]);
    }
  }
  ScriptApp.newTrigger('onFormSubmit').forForm(form).onFormSubmit().create();
  console.log('Installable onFormSubmit trigger created for ' + form.getTitle());
}

/** Run from the script editor to confirm the Cloud Function URL answers. */
function verifyIngestEndpoint() {
  var config = readConfig_();
  var res = UrlFetchApp.fetch(config.url, {
    method: 'get',
    muteHttpExceptions: true,
  });
  var code = res.getResponseCode();
  console.log(code + ' ' + res.getContentText());
  if (code !== 200) {
    throw new Error('Ingest URL is not reachable: HTTP ' + code);
  }
}

function readConfig_() {
  var props = PropertiesService.getScriptProperties();
  var url = props.getProperty('INGEST_URL');
  var secret =
    props.getProperty('FORM_INGESTION_SECRET') ||
    props.getProperty('INGEST_SHARED_SECRET');
  if (!url || !secret) {
    throw new Error(
      'Set Script Properties INGEST_URL and FORM_INGESTION_SECRET before submitting the form.'
    );
  }
  return { url: url, secret: secret };
}

function postWithRetry_(url, secret, body) {
  var waits = [0, 2000, 5000];
  var lastText = '';
  var lastCode = 0;
  for (var attempt = 0; attempt < waits.length; attempt++) {
    if (waits[attempt]) Utilities.sleep(waits[attempt]);
    var res = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      headers: { 'X-Ingest-Secret': secret },
      payload: JSON.stringify(body),
      muteHttpExceptions: true,
    });
    lastCode = res.getResponseCode();
    lastText = res.getContentText();
    if (lastCode >= 200 && lastCode < 300) {
      return { code: lastCode, body: lastText };
    }
    var retryable = lastCode === 408 || lastCode === 429 || lastCode >= 500;
    if (!retryable) {
      throw new Error('Ingest rejected: HTTP ' + lastCode + ' ' + lastText);
    }
  }
  throw new Error('Ingest failed after retries: HTTP ' + lastCode + ' ' + lastText);
}

