import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { complaintService } from '../../services/complaintService';
import { useAuth } from '../../hooks/useAuth';
import { Loading } from '../../components/common/Loading';
import { ErrorState } from '../../components/common/ErrorState';
import { StatusBadge } from '../../components/common/StatusBadge';
import { ComplaintTimeline } from '../../components/complaints/ComplaintTimeline';
import { EvidencePhotoViewer } from '../../components/complaints/EvidencePhotoViewer';
import { ResolutionReportView } from '../../components/complaints/ResolutionReportView';
import { formatDate } from '../../utils/formatDate';
import { getDepartmentLabel } from '../../constants/departmentLabels';
import { ArrowLeft, MapPin, Calendar, User, Building } from 'lucide-react';

export const ComplaintDetails = () => {
  const { id } = useParams();
  const { role } = useAuth();
  const [complaint, setComplaint] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchDetails = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await complaintService.getComplaintById(id);
      setComplaint(data);
    } catch (err) {
      setError('Failed to fetch complaint details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDetails();
  }, [id]);

  if (loading) return <Loading message="Loading complaint details..." />;
  if (error || !complaint) return <ErrorState message={error || 'Complaint not found'} onRetry={fetchDetails} />;

  // Dynamic back link based on user role
  const backLink = role === 'admin' 
    ? '/admin/complaints' 
    : role === 'engineer' 
      ? '/engineer/complaints' 
      : '/citizen/complaints';
  const backLabel = role === 'admin' 
    ? 'Back to Admin Registry' 
    : role === 'engineer' 
      ? 'Back to Assigned Tasks' 
      : 'Back to My Complaints';

  const activeAssignments = (complaint.assignments || []).filter((a) => a.status !== 'Cancelled');

  return (
    <div className="page-container">
      <Link to={backLink} className="back-link">
        <ArrowLeft size={16} /> {backLabel}
      </Link>

      <div className="details-header">
        <div>
          <span className="details-id">Complaint #{complaint._id || complaint.id}</span>
          <h1 className="page-title">{complaint.title || complaint.description || 'Complaint Details'}</h1>
        </div>
        <div className="status-badges-row" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <StatusBadge status={complaint.status} type="status" />
          {complaint.progress?.total > 1 && (
            <span style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-muted)' }}>
              {complaint.progress.resolved} of {complaint.progress.total} departments done
            </span>
          )}
          {complaint.priority && <StatusBadge status={complaint.priority} type="priority" />}
        </div>
      </div>

      <div className="details-grid">
        <div className="details-main">
          {/* Issue Description Card */}
          <div className="card" style={{ marginBottom: '20px' }}>
            <h3>Reported Issue Description</h3>
            <p className="description-text" style={{ fontSize: '1.05rem', lineHeight: 1.6 }}>
              {complaint.description}
            </p>
          </div>

          {/* Citizen Evidence Photo & Authenticity Verification */}
          <EvidencePhotoViewer
            images={complaint.images}
            aiDetection={complaint.aiDetection}
            showDetections={role === 'admin'}
            showAiDiagnosis={false}
            createdAt={complaint.createdAt}
            title="Citizen Submitted Evidence Photo"
          />

          {/* Engineer's Resolution Report & Before/After Proof */}
          <div style={{ marginTop: '20px' }}>
            <ResolutionReportView complaint={complaint} />
          </div>
        </div>

        <div className="details-sidebar card">
          <h3>Complaint Information</h3>
          <div className="info-list">
            <div className="info-item">
              <Calendar size={18} />
              <div>
                <strong>Reported On:</strong>
                <p>{formatDate(complaint.createdAt)}</p>
              </div>
            </div>

            {(complaint.location?.address || complaint.locationName) && (
              <div className="info-item">
                <MapPin size={18} />
                <div>
                  <strong>Location:</strong>
                  <p>{complaint.location?.address || complaint.locationName}</p>
                </div>
              </div>
            )}

            {/* Assignments list or legacy fields */}
            {activeAssignments.length > 0 ? (
              <div className="info-item" style={{ alignItems: 'flex-start' }}>
                <Building size={18} style={{ marginTop: '3px' }} />
                <div style={{ width: '100%' }}>
                  <strong>Assigned Departments:</strong>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '6px' }}>
                    {activeAssignments.map((a) => (
                      <div key={a._id || a.department} style={{ fontSize: '0.88rem' }}>
                        <div><strong>{getDepartmentLabel(a.department)}:</strong> {a.engineerId?.name || 'Engineer Assigned'}</div>
                        <div style={{ marginTop: '2px' }}><StatusBadge status={a.status} type="status" /></div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <>
                {complaint.department && (
                  <div className="info-item">
                    <Building size={18} />
                    <div>
                      <strong>Department:</strong>
                      <p>{getDepartmentLabel(complaint.department)}</p>
                    </div>
                  </div>
                )}

                {complaint.assignedEngineerId && (
                  <div className="info-item">
                    <User size={18} />
                    <div>
                      <strong>Assigned Engineer:</strong>
                      <p>{complaint.assignedEngineerId.name || complaint.assignedEngineerId}</p>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      <div className="card timeline-section">
        <ComplaintTimeline history={complaint.history || []} currentStatus={complaint.status} />
      </div>
    </div>
  );
};
