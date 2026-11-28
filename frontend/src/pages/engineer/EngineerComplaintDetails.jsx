import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { complaintService } from '../../services/complaintService';
import { useToast } from '../../hooks/useToast';
import { Loading } from '../../components/common/Loading';
import { ErrorState } from '../../components/common/ErrorState';
import { StatusBadge } from '../../components/common/StatusBadge';
import { Button } from '../../components/common/Button';
import { EvidencePhotoViewer } from '../../components/complaints/EvidencePhotoViewer';
import { ResolutionReportView } from '../../components/complaints/ResolutionReportView';
import { formatDate } from '../../utils/formatDate';
import { getDepartmentLabel } from '../../constants/departmentLabels';
import { ArrowLeft, MapPin, Calendar, Wrench, CheckCircle, Building } from 'lucide-react';

export const EngineerComplaintDetails = () => {
  const { id } = useParams();
  const [complaint, setComplaint] = useState(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState(null);

  const { addToast } = useToast();
  const navigate = useNavigate();

  const fetchDetails = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await complaintService.getComplaintById(id);
      setComplaint(data);
    } catch (err) {
      setError('Failed to load complaint assignment details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDetails();
  }, [id]);

  const handleStartProgress = async () => {
    setUpdating(true);
    try {
      await complaintService.updateStatus(id, 'In Progress');
      addToast('Task marked as In Progress', 'success');
      fetchDetails();
    } catch (err) {
      addToast('Failed to update status', 'error');
    } finally {
      setUpdating(false);
    }
  };

  if (loading) return <Loading message="Loading work order..." />;
  if (error || !complaint) return <ErrorState message={error || 'Work order not found'} onRetry={fetchDetails} />;

  const myStatus = complaint.myAssignment?.status || complaint.status;
  const isMyResolved = myStatus === 'Resolved';
  const otherAssignments = (complaint.assignments || []).filter(
    (a) => a._id?.toString() !== complaint.myAssignment?._id?.toString()
  );

  return (
    <div className="page-container">
      <Link to="/engineer/complaints" className="back-link">
        <ArrowLeft size={16} /> Back to Assigned Work
      </Link>

      <div className="details-header">
        <div>
          <span className="details-id">Task #{complaint._id || complaint.id}</span>
          <h1 className="page-title">{complaint.title || complaint.description || 'Work Order'}</h1>
        </div>
        <div className="status-badges-row" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <StatusBadge status={complaint.status} type="status" />
          {complaint.progress?.total > 1 && (
            <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)' }}>
              ({complaint.progress.resolved}/{complaint.progress.total} departments done)
            </span>
          )}
          {complaint.priority && <StatusBadge status={complaint.priority} type="priority" />}
        </div>
      </div>

      <div className="details-grid">
        <div className="details-main">
          <div className="card" style={{ marginBottom: '20px' }}>
            <h3>Issue Description & Work Order Scope</h3>
            <p className="description-text" style={{ fontSize: '1.05rem', lineHeight: 1.6 }}>
              {complaint.description}
            </p>
          </div>

          {/* Citizen Authentic Photo & Problem Identification */}
          <EvidencePhotoViewer
            images={complaint.images}
            aiDetection={complaint.aiDetection}
            createdAt={complaint.createdAt}
            title="Citizen Photo & Defect Identification"
          />

          {/* Action Panel for Active Tasks based on myAssignment.status */}
          {!isMyResolved && (
            <div className="engineer-action-panel card" style={{ marginTop: '20px', padding: '20px' }}>
              <h4>Field Engineering Actions ({getDepartmentLabel(complaint.myAssignment?.department)})</h4>
              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginTop: '12px' }}>
                {myStatus === 'Assigned' && (
                  <Button
                    variant="primary"
                    onClick={handleStartProgress}
                    loading={updating}
                    icon={Wrench}
                  >
                    Mark Work as In Progress
                  </Button>
                )}

                {(myStatus === 'In Progress' || myStatus === 'Assigned') && (
                  <Button
                    variant="success"
                    onClick={() => navigate(`/engineer/complaints/${id}/resolve`)}
                    icon={CheckCircle}
                  >
                    Complete Work & Submit Resolution Report
                  </Button>
                )}
              </div>
            </div>
          )}

          {/* Other departments card */}
          {otherAssignments.length > 0 && (
            <div className="card" style={{ marginTop: '20px' }}>
              <h4 style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: '0 0 12px' }}>
                <Building size={18} /> Other Department Assignments
              </h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {otherAssignments.map((a) => (
                  <div key={a._id || a.department} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.9rem' }}>
                    <div>
                      <strong>{getDepartmentLabel(a.department)}:</strong> {a.engineerId?.name || 'Assigned Engineer'}
                    </div>
                    <StatusBadge status={a.status} type="status" />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Resolution Report (if my assignment is completed) */}
          {isMyResolved && (
            <div style={{ marginTop: '20px' }}>
              <ResolutionReportView complaint={complaint} />
            </div>
          )}
        </div>

        <div className="details-sidebar card">
          <h3>Task Details</h3>
          <div className="info-list">
            <div className="info-item">
              <Calendar size={18} />
              <div>
                <strong>Assigned Date:</strong>
                <p>{formatDate(complaint.myAssignment?.assignedAt || complaint.createdAt)}</p>
              </div>
            </div>

            <div className="info-item">
              <Building size={18} />
              <div>
                <strong>My Department:</strong>
                <p>{getDepartmentLabel(complaint.myAssignment?.department)}</p>
              </div>
            </div>

            <div className="info-item">
              <Wrench size={18} />
              <div>
                <strong>My Status:</strong>
                <div style={{ marginTop: '4px' }}>
                  <StatusBadge status={myStatus} type="status" />
                </div>
              </div>
            </div>

            {(complaint.location?.address || complaint.locationName) && (
              <div className="info-item">
                <MapPin size={18} />
                <div>
                  <strong>Site Address:</strong>
                  <p>{complaint.location?.address || complaint.locationName}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
