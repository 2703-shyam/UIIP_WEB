import React, { useState } from 'react';
import { 
  CheckCircle, 
  Wrench, 
  UserCheck, 
  Calendar, 
  FileCheck, 
  ZoomIn, 
  X, 
  ArrowRight,
  ShieldCheck,
  Building,
  Clock
} from 'lucide-react';
import { formatDate } from '../../utils/formatDate';
import { DEPARTMENTS } from '../../constants/departments';
import { getDepartmentLabel } from '../../constants/departmentLabels';
import { StatusBadge } from '../common/StatusBadge';

export const ResolutionReportView = ({ complaint }) => {
  const [lightboxImg, setLightboxImg] = useState(null);
  const [lightboxTitle, setLightboxTitle] = useState('');

  if (!complaint) return null;

  // Extract resolved assignments
  let resolvedAssignments = (complaint.assignments || []).filter((a) => a.status === 'Resolved');
  const pendingAssignments = (complaint.assignments || []).filter((a) => a.status !== 'Resolved' && a.status !== 'Cancelled');

  // Fallback for legacy complaints with no assignments
  if (resolvedAssignments.length === 0 && (complaint.status === 'Resolved' || complaint.resolutionDetails)) {
    resolvedAssignments = [{
      _id: 'legacy',
      department: complaint.department || DEPARTMENTS[0],
      engineerId: complaint.assignedEngineerId,
      resolutionDetails: complaint.resolutionDetails,
      resolutionImages: complaint.resolutionImages || [],
      resolutionCaptures: complaint.resolutionCaptures || [],
      resolvedAt: complaint.resolvedAt || complaint.updatedAt,
      status: 'Resolved'
    }];
  }

  if (resolvedAssignments.length === 0) {
    return null;
  }

  const citizenImg = complaint.images && complaint.images.length > 0 ? complaint.images[0] : null;
  const isPartiallyResolved = complaint.status === 'Partially Resolved';
  const totalCount = (complaint.assignments || []).filter((a) => a.status !== 'Cancelled').length;

  return (
    <div className="resolution-report-container card">
      {/* Header Banner */}
      <div className="resolution-report-header">
        <div className="report-badge-icon">
          <CheckCircle size={28} className="text-success" />
        </div>
        <div className="report-header-text">
          <div className="badge-resolved-pill">
            <ShieldCheck size={14} /> Official Resolution Report
          </div>
          <h2 className="report-main-title">
            {isPartiallyResolved
              ? `Partially Resolved — ${resolvedAssignments.length} of ${totalCount} departments complete`
              : 'Issue Resolved & Repaired'}
          </h2>
          <p className="report-subtitle">
            Technical resolution report and field evidence submitted by the assigned engineer(s).
          </p>
        </div>
      </div>

      {/* Render one block per resolved assignment */}
      {resolvedAssignments.map((assignment, aIdx) => {
        const engObj = assignment.engineerId;
        const engineerName = engObj?.name || (typeof engObj === 'string' ? engObj : 'Field Engineer');
        const deptLabel = getDepartmentLabel(assignment.department || engObj?.department);
        const resolvedDate = assignment.resolvedAt || assignment.updatedAt || Date.now();
        const resImages = assignment.resolutionImages || [];
        const capture = assignment.resolutionCaptures?.[0];

        return (
          <div
            key={assignment._id || aIdx}
            style={{
              marginTop: aIdx > 0 ? '28px' : '16px',
              paddingTop: aIdx > 0 ? '24px' : '0',
              borderTop: aIdx > 0 ? '2px dashed var(--border-color, #e2e8f0)' : 'none'
            }}
          >
            {/* Engineer & Audit Metadata Strip */}
            <div className="resolution-meta-strip">
              <div className="meta-strip-item">
                <Building size={18} className="meta-icon" />
                <div>
                  <span className="meta-strip-label">Department:</span>
                  <strong className="meta-strip-val">{deptLabel}</strong>
                </div>
              </div>

              <div className="meta-strip-item">
                <UserCheck size={18} className="meta-icon" />
                <div>
                  <span className="meta-strip-label">Resolved By Engineer:</span>
                  <strong className="meta-strip-val">{engineerName}</strong>
                </div>
              </div>

              <div className="meta-strip-item">
                <Calendar size={18} className="meta-icon" />
                <div>
                  <span className="meta-strip-label">Resolution Date:</span>
                  <strong className="meta-strip-val">{formatDate(resolvedDate)}</strong>
                </div>
              </div>
            </div>

            {/* Resolution Work Log / Technical Summary */}
            <div className="resolution-details-block" style={{ marginTop: '16px' }}>
              <h4 className="block-title">
                <FileCheck size={18} className="text-primary" /> Technical Resolution Notes — {deptLabel}
              </h4>
              <div className="work-log-content">
                <p>{assignment.resolutionDetails || 'Repairs completed according to municipal infrastructure standards.'}</p>
              </div>
            </div>

            {/* Side-by-Side Before & After Visual Comparison */}
            <div className="before-after-section" style={{ marginTop: '16px' }}>
              <h4 className="block-title">
                <Wrench size={18} className="text-primary" /> Visual Inspection: Before vs. After ({deptLabel})
              </h4>
              
              <div className="before-after-grid">
                {/* Column 1: Citizen Original Evidence */}
                <div className="comparison-card before-card">
                  <div className="comparison-header">
                    <span className="comparison-tag tag-before">BEFORE • Citizen Report</span>
                    <span className="comparison-date">{formatDate(complaint.createdAt)}</span>
                  </div>
                  <div className="comparison-image-wrapper">
                    {citizenImg ? (
                      <div 
                        className="comparison-img-box"
                        onClick={() => {
                          setLightboxImg(citizenImg);
                          setLightboxTitle('BEFORE: Citizen Evidence Photo');
                        }}
                      >
                        <img src={citizenImg} alt="Before repairs" className="comparison-img" />
                        <div className="img-hover-overlay">
                          <ZoomIn size={18} /> Click to Enlarge
                        </div>
                      </div>
                    ) : (
                      <div className="comparison-placeholder">
                        <span>No before photo available</span>
                      </div>
                    )}
                  </div>
                  <div className="comparison-caption">
                    <strong>Detected issue:</strong> {complaint.aiDetection?.primaryClass || 'Reported Issue'}
                  </div>
                </div>

                <div className="comparison-divider">
                  <div className="arrow-circle">
                    <ArrowRight size={20} />
                  </div>
                </div>

                {/* Column 2: Engineer Resolution Proof */}
                <div className="comparison-card after-card">
                  <div className="comparison-header">
                    <span className="comparison-tag tag-after">AFTER • {deptLabel} Proof</span>
                    <span className="comparison-date">{formatDate(resolvedDate)}</span>
                  </div>
                  <div className="comparison-image-wrapper">
                    {resImages.length > 0 ? (
                      <div className="resolution-images-gallery">
                        {resImages.map((rImg, idx) => (
                          <div 
                            key={idx} 
                            className="comparison-img-box"
                            onClick={() => {
                              setLightboxImg(rImg);
                              setLightboxTitle(`AFTER: ${deptLabel} Proof #${idx + 1}`);
                            }}
                          >
                            <img src={rImg} alt={`After repairs ${idx + 1}`} className="comparison-img" />
                            <div className="img-hover-overlay">
                              <ZoomIn size={18} /> Click to Enlarge
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="comparison-placeholder">
                        <CheckCircle size={32} className="text-success" />
                        <span>Work verified on site by municipal department.</span>
                      </div>
                    )}
                  </div>
                  <div className="comparison-caption">
                    <strong>Status:</strong> Repaired & Verified Complete
                    {capture?.distanceFromIssueM != null && (
                      <div>{capture.source === 'device' ? 'Uploaded on-site' : 'Captured on-site'}, {Math.round(capture.distanceFromIssueM)} m from issue location</div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })}

      {/* Pending assignments list */}
      {pendingAssignments.length > 0 && (
        <div style={{ marginTop: '24px', padding: '16px', background: 'var(--surface-muted, #f8fafc)', borderRadius: '8px' }}>
          <h4 style={{ margin: '0 0 10px', fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Clock size={16} /> Awaiting Completion by Other Departments
          </h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {pendingAssignments.map((a) => (
              <div key={a._id || a.department} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.9rem' }}>
                <span>
                  <strong>Awaiting {getDepartmentLabel(a.department)}</strong> — {a.engineerId?.name || 'Assigned Engineer'}
                </span>
                <StatusBadge status={a.status} type="status" />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Lightbox for Zooming Before or After Photos */}
      {lightboxImg && (
        <div className="evidence-lightbox-overlay" onClick={() => setLightboxImg(null)}>
          <div className="lightbox-content" onClick={(e) => e.stopPropagation()}>
            <div className="lightbox-header">
              <div className="lightbox-title-area">
                <CheckCircle size={20} className="text-success" />
                <span>{lightboxTitle}</span>
              </div>
              <button 
                type="button" 
                className="lightbox-btn-close" 
                onClick={() => setLightboxImg(null)}
              >
                <X size={20} />
              </button>
            </div>
            <div className="lightbox-image-wrapper">
              <img src={lightboxImg} alt="Enlarged inspection" className="lightbox-img" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
