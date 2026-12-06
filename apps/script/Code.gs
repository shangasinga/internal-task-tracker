/**
 * Intake Google Form adapter.
 * Bind this project to the Form (Extensions → Apps Script), paste this file as Code.gs,
 * set Script Properties, then run installFormSubmitTrigger once.
 *
 * Script Properties (Project Settings → Script properties):
 *   INGEST_URL               https://us-central1-bms-task-mgt.cloudfunctions.net/ingestFormSubmission
 *   FORM_INGESTION_SECRET    same value as Cloud Functions FORM_INGESTION_SECRET
 *
 * Team notification (optional — sensible defaults when unset):
 *   TEAM_NOTIFY_ENABLED      "false" to disable the group email without redeploying (default: true)
 *   TEAM_NOTIFY_EMAIL        group recipient (default: bms@sunking.com)
 *   TEAM_NOTIFY_FROM_NAME    From display name (default: "BMS Automation Intake")
 *
 * The group address is the To recipient; the form requester is CC'd on
 * successful ingestion so they can see the request reached the team. Failure
 * alerts stay team-only — they contain internal error detail.
 *
 * The notification is sent by MailApp as the account that owns the form-submit
 * trigger, so install/authorize this script under bms.scripts@sunking.com for
 * the sender address to match. MailApp only sets the display name via `name`;
 * the mailbox itself must be bms.scripts@sunking.com.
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

  var ingest = { ok: false, code: 0, ticketNumber: '', needsReview: false, error: '' };
  try {
    var result = postWithRetry_(config.url, config.secret, body);
    ingest = parseIngestResult_(result);
  } catch (err) {
    ingest.error = String((err && err.message) || err);
  }

  // Team alert must never break ingestion, and must fire even when ingestion failed.
  notifyBmsTeam_(config, {
    sourceResponseId: responseId,
    submittedAt: submittedAt,
    requesterEmail: respondentEmail,
    fields: fields,
    ingest: ingest,
  });

  if (!ingest.ok) {
    throw new Error('Ingest failed: ' + ingest.error);
  }

  console.log(
    JSON.stringify({
      ok: true,
      sourceResponseId: responseId,
      status: ingest.code,
      ticketNumber: ingest.ticketNumber,
      notified: config.notifyEnabled ? config.notifyEmail : 'disabled',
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
 * Success shape from ingestFormSubmission: 201/200 with
 * { ok, created, requestId, ticketNumber, needsReview, processingStatus }.
 */
function parseIngestResult_(result) {
  var parsed = {};
  try {
    parsed = JSON.parse(result.body) || {};
  } catch (ignore) {}
  return {
    ok: result.code >= 200 && result.code < 300 && parsed.ok !== false,
    code: result.code,
    ticketNumber: String(parsed.ticketNumber || ''),
    needsReview: Boolean(parsed.needsReview),
    error: '',
  };
}

/**
 * Internal heads-up to the BMS team when a form is submitted.
 * Deliberately sent through MailApp here (internal, fire-and-forget) rather
 * than the Zapier outbox: requester-facing confirmations still go through
 * Cloud Functions → Zapier. Never throws — a broken email must not fail intake.
 */
function notifyBmsTeam_(config, ctx) {
  if (!config.notifyEnabled) return;
  try {
    var fields = ctx.fields || {};
    var ingest = ctx.ingest || { ok: false };
    var ticket = ingest.ticketNumber || '';
    var requester = asText_(ctx.requesterEmail);
    var requestType = asText_(fields.requestType) || 'Automation request';
    var subject = ingest.ok
      ? 'New request ' +
        (ticket ? ticket + ' — ' : '') +
        truncate_(requestType, 40) +
        (requester ? ' (' + requester + ')' : '')
      : 'INGESTION FAILED — form submission ' + ctx.sourceResponseId;

    var rows = [
      ['Request ID', ticket || '(not allocated)'],
      ['Status', ingest.ok ? (ingest.needsReview ? 'Received — needs review' : 'Received') : 'INGESTION FAILED — investigate'],
      ['Request type', asText_(fields.requestType)],
      ['Systems', asList_(fields.systems).join(', ')],
      ['Department', asText_(fields.department)],
      ['Countries', asList_(fields.countries).join(', ')],
      ['Priority', asText_(fields.priority)],
      ['Time requirement', asText_(fields.timeRequirementDays)],
      ['Assign To', asText_(fields.submittedAssignee)],
      ['Requester', asText_(ctx.requesterEmail)],
      ['Submitted (UTC)', ctx.submittedAt ? ctx.submittedAt.toISOString() : ''],
      ['Form response ID', asText_(ctx.sourceResponseId)],
    ];

    var text = subject + '\n\n' + rows.map(function (row) {
      return row[0] + ': ' + (row[1] || '—');
    }).join('\n');
    if (ingest.error) text += '\n\nIngest error: ' + ingest.error;

    var html = '<p><b>' + escapeHtml_(subject) + '</b></p>' +
      '<table cellpadding="4" cellspacing="0" style="border-collapse:collapse">' +
      rows.map(function (row) {
        return '<tr><td style="border:1px solid #ccc"><b>' + escapeHtml_(row[0]) +
          '</b></td><td style="border:1px solid #ccc">' +
          escapeHtml_(row[1] || '—').replace(/\n/g, '<br>') + '</td></tr>';
      }).join('') +
      '</table>';
    var description = asText_(fields.description);
    if (description) {
      html += '<p><b>Description</b></p><p>' + escapeHtml_(description).replace(/\n/g, '<br>') + '</p>';
      text += '\n\nDescription:\n' + description;
    }
    if (ingest.error) html += '<p><b>Ingest error:</b> ' + escapeHtml_(ingest.error) + '</p>';

    var mailParams = {
      to: config.notifyEmail,
      name: config.notifyFromName,
      subject: '[BMS Tracker] ' + subject,
      htmlBody: html,
      body: text,
    };
    // Keep the requester in the loop — but only on success. Failure alerts
    // carry internal error detail and stay team-only.
    if (ingest.ok && requester && requester.toLowerCase() !== String(config.notifyEmail).toLowerCase()) {
      mailParams.cc = requester;
    }
    MailApp.sendEmail(mailParams);
  } catch (err) {
    console.error('notifyBmsTeam failed: ' + String((err && err.message) || err));
  }
}

function truncate_(value, max) {
  var text = asText_(value);
  return text.length > max ? text.slice(0, max - 1) + '…' : text;
}

function escapeHtml_(value) {
  return asText_(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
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
  return {
    url: url,
    secret: secret,
    notifyEnabled:
      String(props.getProperty('TEAM_NOTIFY_ENABLED') || 'true').toLowerCase() !==
      'false',
    notifyEmail: props.getProperty('TEAM_NOTIFY_EMAIL') || 'bms@sunking.com',
    notifyFromName:
      props.getProperty('TEAM_NOTIFY_FROM_NAME') || 'BMS Automation Intake',
  };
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

