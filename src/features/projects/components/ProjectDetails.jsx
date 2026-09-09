import React, { useEffect, useState } from "react";
import { db } from "../../../../firebaseConfig";
import { getDocs, collection } from "firebase/firestore";
import { formatTimestamp, formatArrayData } from "../../../utils/statusHelpers";
import StatusBadge from "../../../components/shared/StatusBadge";
import ModalFormSection from "../../../components/shared/ModalFormSection";
import TablePagination from "../../../components/shared/TablePagination";

function ProjectDetails({ project }) {
  const [isLoading, setIsLoading] = useState(false);
  const [historyData, setHistoryData] = useState([]);
  const [phases, setPhases] = useState(project?.projectPhases || []);
  const [phasePageIndex, setPhasePageIndex] = useState(0);
  const [historyPageIndex, setHistoryPageIndex] = useState(0);
  const INNER_PAGE_SIZE = 8;

  useEffect(() => {
    if (!project?.id) return;
    let mounted = true;
    const fetchHistory = async () => {
      try {
        setIsLoading(true);
        const historyRef = collection(db, "projects", project.id, "history");
        const historySnapshot = await getDocs(historyRef);
        if (!mounted) return;
        setHistoryData(
          historySnapshot.docs.map((snapDoc) => ({ id: snapDoc.id, ...snapDoc.data() }))
        );
      } catch {
        if (mounted) setHistoryData([]);
      } finally {
        if (mounted) setIsLoading(false);
      }
    };
    fetchHistory();
    return () => { mounted = false; };
  }, [project?.id]);

  useEffect(() => {
    if (!project?.id) return;
    let mounted = true;
    const loadPhases = async () => {
      if ((project.projectPhases || []).length > 0) {
        setPhases(project.projectPhases);
        return;
      }
      try {
        const phasesRef = collection(db, 'projectPhases');
        const snapshot = await getDocs(phasesRef);
        const matched = snapshot.docs
          .map((d) => ({ phaseId: d.id, ...d.data() }))
          .filter((p) => p.projectId === project.id);
        if (mounted) setPhases(matched);
      } catch {
        if (mounted) setPhases([]);
      }
    };
    loadPhases();
    return () => { mounted = false; };
  }, [project?.id, project?.projectPhases]);

  if (!project) return null;

  const paginate = (data, pageIndex) => {
    const start = pageIndex * INNER_PAGE_SIZE;
    return data.slice(start, start + INNER_PAGE_SIZE);
  };

  const phasePages = Math.max(1, Math.ceil(phases.length / INNER_PAGE_SIZE));
  const historyPages = Math.max(1, Math.ceil(historyData.length / INNER_PAGE_SIZE));
  const pagedPhases = paginate(phases, phasePageIndex);
  const pagedHistory = paginate(historyData, historyPageIndex);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={project.projectStatus} />
        <span className="badge-priority">{project.projectPriority || 'Medium'}</span>
        <span className="badge-type">{project.projectType || 'Technology'}</span>
      </div>

      <ModalFormSection title="Summary">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <DetailField label="Project lead" value={formatArrayData(project.projectLeads)} />
          <DetailField label="Team owner" value={project.projectTeam} />
          <DetailField label="Members" value={formatArrayData(project.projectAssignees)} />
          <DetailField label="Start date" value={project.projectStartDate || '—'} />
          <DetailField label="Due date" value={project.projectDueDate || '—'} />
          <DetailField label="Stakeholders" value={project.projectStakeholders || '—'} />
          <DetailField label="Created by" value={project.addedBy || '—'} />
          <DetailField label="Created at" value={formatTimestamp(project.createdAt)} />
          <DetailField label="Phases" value={phases.length} />
        </div>
      </ModalFormSection>

      {project.projectDescription && (
        <ModalFormSection title="Description">
          <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap rounded-xl bg-slate-50 border border-slate-100 p-4">
            {project.projectDescription}
          </p>
        </ModalFormSection>
      )}

      <ModalFormSection title="Phases" description={`${phases.length} phase(s) in this delivery`}>
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="data-table text-sm">
            <thead>
              <tr>
                <th>Phase</th>
                <th>Status</th>
                <th>Due</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {pagedPhases.length === 0 ? (
                <tr>
                  <td colSpan={4} className="text-center text-slate-400 py-8">
                    {isLoading ? 'Loading…' : 'No phases yet'}
                  </td>
                </tr>
              ) : (
                pagedPhases.map((data) => (
                  <tr key={data.phaseId || data.id}>
                    <td className="font-medium text-slate-800">{data.phaseName}</td>
                    <td><StatusBadge status={data.phaseStatus || 'Open'} /></td>
                    <td className="text-slate-600">{data.phaseDueDate || '—'}</td>
                    <td className="text-slate-500 text-xs">{data.addedAt || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {phases.length > INNER_PAGE_SIZE && (
          <TablePagination
            pageIndex={phasePageIndex}
            totalPages={phasePages}
            pageSize={INNER_PAGE_SIZE}
            totalItems={phases.length}
            currentCount={pagedPhases.length}
            onPrev={() => setPhasePageIndex((p) => Math.max(0, p - 1))}
            onNext={() => setPhasePageIndex((p) => Math.min(phasePages - 1, p + 1))}
            itemLabel="phases"
          />
        )}
      </ModalFormSection>

      <ModalFormSection title="History" description="Audit trail of project changes">
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="data-table text-sm">
            <thead>
              <tr>
                <th>Event</th>
                <th>From</th>
                <th>To</th>
                <th>By</th>
                <th>When</th>
              </tr>
            </thead>
            <tbody>
              {pagedHistory.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center text-slate-400 py-8">
                    {isLoading ? 'Loading…' : 'No history recorded'}
                  </td>
                </tr>
              ) : (
                pagedHistory.map((data) => (
                  <tr key={data.id}>
                    <td className="font-medium text-slate-800">{data.event}</td>
                    <td className="text-slate-600">{data.from || '—'}</td>
                    <td className="text-slate-600">{data.to || '—'}</td>
                    <td className="text-slate-600">{data.user || '—'}</td>
                    <td className="text-slate-500 text-xs">{formatTimestamp(data.timestamp)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {historyData.length > INNER_PAGE_SIZE && (
          <TablePagination
            pageIndex={historyPageIndex}
            totalPages={historyPages}
            pageSize={INNER_PAGE_SIZE}
            totalItems={historyData.length}
            currentCount={pagedHistory.length}
            onPrev={() => setHistoryPageIndex((p) => Math.max(0, p - 1))}
            onNext={() => setHistoryPageIndex((p) => Math.min(historyPages - 1, p + 1))}
            itemLabel="events"
          />
        )}
      </ModalFormSection>
    </div>
  );
}

function DetailField({ label, value }) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{label}</p>
      <p className="mt-0.5 text-sm font-medium text-slate-800">{value ?? '—'}</p>
    </div>
  );
}

export default ProjectDetails;
