import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { complaintService } from '../../services/complaintService';
import { userService } from '../../services/userService';
import { useToast } from '../../hooks/useToast';
import { Loading } from '../../components/common/Loading';
import { ErrorState } from '../../components/common/ErrorState';
import { Select } from '../../components/common/Select';
import { Button } from '../../components/common/Button';
import { StatusBadge } from '../../components/common/StatusBadge';
import { EvidencePhotoViewer } from '../../components/complaints/EvidencePhotoViewer';
import { ResolutionReportView } from '../../components/complaints/ResolutionReportView';
import { PRIORITY_LEVELS, SEVERITY_LEVELS } from '../../constants/priority';
import { DEPARTMENTS, normalizeDepartment } from '../../constants/departments';
import { getDepartmentLabel } from '../../constants/departmentLabels';
import { Trash2 } from 'lucide-react';

export const VerifyComplaint = () => {
  const { id } = useParams();
  const [complaint, setComplaint] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [cancellingId, setCancellingId] = useState(null);
  const [error, setError] = useState(null);

  // Form state
  const [severity, setSeverity] = useState(SEVERITY_LEVELS.MODERATE);
  const [priority, setPriority] = useState(PRIORITY_LEVELS.MEDIUM);
  // selected: { [dept]: engineerId } (dept key exists => checked)
  const [selected, setSelected] = useState({});
  // engineersByDept: { [dept]: Engineer[] }
  const [engineersByDept, setEngineersByDept] = useState({});

  const { addToast } = useToast();
  const navigate = useNavigate();

  const fetchEngineersForDept = async (dept) => {
    if (engineersByDept[dept]) return engineersByDept[dept];
    try {
      const list = await userService.getEngineers(dept);
      const safeList = list || [];
      setEngineersByDept((prev) => ({ ...prev, [dept]: safeList }));
      return safeList;
    } catch {
      setEngineersByDept((prev) => ({ ...prev, [dept]: [] }));
      return [];
    }
  };

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const compData = await complaintService.getComplaintById(id);
      setComplaint(compData);

      setSeverity(compData.severity || SEVERITY_LEVELS.MODERATE);
      setPriority(compData.priority || compData.aiDetection?.priority || PRIORITY_LEVELS.MEDIUM);

      // Determine initial pre-checked departments
      let initialDepts = [];
      if (Array.isArray(compData.departments) && compData.departments.length > 0) {
        initialDepts = compData.departments.map(normalizeDepartment).filter(Boolean);
      } else if (compData.department) {
        initialDepts = [normalizeDepartment(compData.department)].filter(Boolean);
      } else if (compData.aiDetection?.suggestedDepartment) {
        initialDepts = [normalizeDepartment(compData.aiDetection.suggestedDepartment)].filter(Boolean);
      } else if (Array.isArray(compData.aiDetection?.detections)) {
        const detected = compData.aiDetection.detections
          .map((d) => normalizeDepartment(d.department))
          .filter(Boolean);
        initialDepts = [...new Set(detected)];
      }

      // Filter out departments that already have active assignments
      const existingAssignedDepts = new Set(
        (compData.assignments || [])
          .filter((a) => a.status !== 'Cancelled')
          .map((a) => a.department)
      );

      const initialSelected = {};
      for (const dept of initialDepts) {
        if (DEPARTMENTS.includes(dept) && !existingAssignedDepts.has(dept)) {
          initialSelected[dept] = '';
          fetchEngineersForDept(dept);
        }
      }
      setSelected(initialSelected);
    } catch (err) {
      setError('Failed to load complaint verification details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [id]);

  const handleDeptToggle = async (dept) => {
    if (selected[dept] !== undefined) {
      // uncheck
      const copy = { ...selected };
      delete copy[dept];
      setSelected(copy);
    } else {
      // check
      setSelected((prev) => ({ ...prev, [dept]: '' }));
      await fetchEngineersForDept(dept);
    }
  };

  const handleEngineerChange = (dept, engineerId) => {
    setSelected((prev) => ({ ...prev, [dept]: engineerId }));
  };

  const handleCancelAssignment = async (assignmentId) => {
    if (!window.confirm('Are you sure you want to cancel this department assignment?')) return;
    setCancellingId(assignmentId);
    try {
      await complaintService.cancelAssignment(assignmentId);
      addToast('Assignment cancelled', 'success');
      await loadData();
    } catch (err) {
      addToast(err.response?.data?.message || 'Failed to cancel assignment', 'error');
    } finally {
      setCancellingId(null);
    }
  };

  const handleVerifyAndAssign = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const checkedDepts = Object.keys(selected);
      const rows = Object.entries(selected)
        .filter(([, engId]) => Boolean(engId))
        .map(([department, engineerId]) => ({ department, engineerId }));

      // Validation
      const existingActiveAssignments = (complaint.assignments || []).filter((a) => a.status !== 'Cancelled');
      if (complaint.status !== 'Submitted') {
        if (checkedDepts.length === 0 && existingActiveAssignments.length === 0) {
          throw new Error('Please select at least one department to assign.');
        }
        for (const dept of checkedDepts) {
          if (!selected[dept]) {
            throw new Error(`Please select an engineer for ${getDepartmentLabel(dept)}.`);
          }
        }
      } else {
        // Submitted status: allow verify without assignments if no department has an engineer selected
        if (checkedDepts.length > 0 && rows.length > 0 && rows.length !== checkedDepts.length) {
          throw new Error('Please select an engineer for all checked departments, or uncheck them.');
        }
      }

      // 1. If complaint is Submitted, verify it
      if (complaint.status === 'Submitted') {
        const allDeptsToSet = [
          ...new Set([
            ...existingActiveAssignments.map((a) => a.department),
            ...checkedDepts
          ])
        ];
        await complaintService.verifyComplaint(id, {
          severity,
          priority,
          departments: allDeptsToSet.length > 0 ? allDeptsToSet : undefined
        });
      }

      // 2. If assignments are selected, create them
      if (rows.length > 0) {
        await complaintService.assignEngineers(id, rows);
      }

      addToast('Complaint verification and assignments updated successfully!', 'success');
      navigate('/admin/complaints');
    } catch (err) {
      addToast(err.response?.data?.message || err.message || 'Verification failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <Loading message="Loading complaint details..." />;
  if (error || !complaint) return <ErrorState message={error || 'Complaint not found'} onRetry={loadData} />;

  const activeAssignments = (complaint.assignments || []).filter((a) => a.status !== 'Cancelled');
  const activeAssignedDepts = new Set(activeAssignments.map((a) => a.department));

  return (
    <div className="page-container">
      <h1 className="page-title">Verify & Assign Complaint</h1>
      <p className="page-subtitle">Inspect citizen report, evaluate severity, and assign field engineers across departments.</p>

      <div className="details-grid">
        <div className="details-main">
          <div className="card" style={{ marginBottom: '20px' }}>
            <h3>Submitted Issue Description</h3>
            <p className="description-text" style={{ fontSize: '1.05rem', lineHeight: 1.6 }}>
              {complaint.description}
            </p>
          </div>

          {/* Interactive Evidence Photo & Authenticity Verification Viewer */}
          <EvidencePhotoViewer
            images={complaint.images}
            aiDetection={complaint.aiDetection}
            showDetections
            createdAt={complaint.createdAt}
            title="Citizen Submitted Photo & Authenticity Verification"
          />

          {/* Resolution Report if partially or fully resolved */}
          {complaint.assignments?.some((a) => a.status === 'Resolved') && (
            <div style={{ marginTop: '20px' }}>
              <ResolutionReportView complaint={complaint} />
            </div>
          )}
        </div>

        <form onSubmit={handleVerifyAndAssign} className="details-sidebar card">
          <h3>Verification & Assignment Settings</h3>

          <Select
            label="Severity Level"
            name="severity"
            value={severity}
            onChange={(e) => setSeverity(e.target.value)}
            options={Object.values(SEVERITY_LEVELS)}
            required
          />

          <Select
            label="Priority Level"
            name="priority"
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            options={Object.values(PRIORITY_LEVELS)}
            required
          />

          {/* Existing active assignments */}
          {activeAssignments.length > 0 && (
            <div style={{ marginTop: '16px', marginBottom: '16px', padding: '12px', background: 'var(--surface-muted, #f8fafc)', borderRadius: '8px' }}>
              <h4 style={{ margin: '0 0 10px', fontSize: '0.95rem' }}>Active Department Assignments</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {activeAssignments.map((a) => {
                  const aId = a._id || a.id;
                  return (
                    <div key={aId} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.88rem' }}>
                      <div>
                        <strong>{getDepartmentLabel(a.department)}:</strong> {a.engineerId?.name || 'Assigned'}
                        <div style={{ marginTop: '2px' }}>
                          <StatusBadge status={a.status} type="status" />
                        </div>
                      </div>
                      {a.status !== 'Resolved' && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          loading={cancellingId === aId}
                          onClick={() => handleCancelAssignment(aId)}
                          title="Cancel assignment"
                        >
                          <Trash2 size={14} /> Cancel
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Multi-Department Checklist */}
          <div style={{ marginTop: '14px', marginBottom: '16px' }}>
            <label className="form-label" style={{ fontWeight: 600, display: 'block', marginBottom: '8px' }}>
              Assign Responsible Department(s)
            </label>
            <p className="helper-text" style={{ marginBottom: '12px' }}>
              Select up to one engineer per department. Check a department to assign.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {DEPARTMENTS.map((dept) => {
                const isAssigned = activeAssignedDepts.has(dept);
                const isChecked = selected[dept] !== undefined;
                const engineers = engineersByDept[dept] || [];

                return (
                  <div
                    key={dept}
                    style={{
                      padding: '12px',
                      border: '1px solid var(--border-color, #e2e8f0)',
                      borderRadius: '8px',
                      opacity: isAssigned ? 0.6 : 1
                    }}
                  >
                    <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: isAssigned ? 'not-allowed' : 'pointer', fontWeight: 500 }}>
                      <input
                        type="checkbox"
                        checked={isAssigned || isChecked}
                        disabled={isAssigned}
                        onChange={() => handleDeptToggle(dept)}
                      />
                      <span>{getDepartmentLabel(dept)}</span>
                      {isAssigned && <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>(Already assigned)</span>}
                    </label>

                    {!isAssigned && isChecked && (
                      <div style={{ marginTop: '10px', paddingLeft: '24px' }}>
                        <Select
                          label="Field Engineer"
                          name={`eng_${dept}`}
                          value={selected[dept] || ''}
                          onChange={(e) => handleEngineerChange(dept, e.target.value)}
                          placeholder="Select available engineer..."
                          options={engineers.map((eng) => ({
                            value: eng._id || eng.id,
                            label: `${eng.name} (${getDepartmentLabel(eng.department, 'Field')})`
                          }))}
                        />
                        {engineers.length === 0 && (
                          <p className="helper-text" style={{ color: '#dc2626', marginTop: '4px' }}>
                            No active engineers found for {getDepartmentLabel(dept)}.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <Button type="submit" variant="primary" loading={submitting} className="btn-block" style={{ marginTop: '15px' }}>
            Confirm & Save Assignments
          </Button>
        </form>
      </div>
    </div>
  );
};
