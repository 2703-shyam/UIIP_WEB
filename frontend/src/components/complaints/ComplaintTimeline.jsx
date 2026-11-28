import React from 'react';
import { formatDate } from '../../utils/formatDate';
import { CheckCircle2, Clock, ShieldCheck, UserCheck, Wrench, CircleDot } from 'lucide-react';
import { getDepartmentLabel } from '../../constants/departmentLabels';

export const ComplaintTimeline = ({ history = [], currentStatus }) => {
  const steps = [
    { key: 'Submitted', label: 'Submitted', icon: Clock },
    { key: 'Verified', label: 'Verified', icon: ShieldCheck },
    { key: 'Assigned', label: 'Assigned', icon: UserCheck },
    { key: 'In Progress', label: 'In Progress', icon: Wrench },
    { key: 'Partially Resolved', label: 'Partially Resolved', icon: CircleDot },
    { key: 'Resolved', label: 'Resolved', icon: CheckCircle2 }
  ];

  const getStepIndex = (status) => {
    return steps.findIndex((s) => s.key === status);
  };

  const currentIndex = getStepIndex(currentStatus);
  const departmentHistory = history.filter((h) => h.department);

  return (
    <div className="timeline-container">
      <h3 className="timeline-title">Complaint Lifecycle Progress</h3>
      <div className="timeline-steps">
        {steps.map((step, index) => {
          const Icon = step.icon;
          const isDone = index <= currentIndex;
          const isCurrent = index === currentIndex;

          // Find the latest matching history entry for this step
          const matchingEntries = history.filter((entry) => (entry.newStatus || entry.status) === step.key);
          const historyEntry = matchingEntries.length > 0 ? matchingEntries[matchingEntries.length - 1] : null;

          return (
            <div
              key={step.key}
              className={`timeline-step ${isDone ? 'done' : ''} ${isCurrent ? 'current' : ''}`}
            >
              <div className="step-icon-wrapper">
                <Icon size={20} />
              </div>
              <div className="step-content">
                <span className="step-label">{step.label}</span>
                {historyEntry && (
                  <span className="step-date">{formatDate(historyEntry.createdAt || historyEntry.timestamp)}</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Per-department activity logs */}
      {departmentHistory.length > 0 && (
        <div style={{ marginTop: '24px', paddingTop: '16px', borderTop: '1px solid var(--border-color, #e2e8f0)' }}>
          <h4 style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginBottom: '10px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Department Updates
          </h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {departmentHistory.map((h, idx) => (
              <div key={h._id || idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem' }}>
                <span>
                  <strong>[{getDepartmentLabel(h.department)}]</strong> {h.comment || h.newStatus}
                </span>
                <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                  {formatDate(h.createdAt || h.timestamp)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
