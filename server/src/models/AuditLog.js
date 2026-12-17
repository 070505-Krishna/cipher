import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema(
  {
    actor: { type: String, required: true, trim: true },
    actorId: { type: String, default: '', trim: true },
    actorRole: { type: String, default: '', trim: true },
    action: { type: String, required: true, trim: true },
    target: { type: String, default: '', trim: true },
    outcome: {
      type: String,
      enum: ['success', 'failure', 'blocked'],
      default: 'success',
    },
    ip: { type: String, default: 'unknown', trim: true },
    userAgent: { type: String, default: '', trim: true },
  },
  { timestamps: true }
);

auditLogSchema.index({ createdAt: -1 });

export default mongoose.models.AuditLog || mongoose.model('AuditLog', auditLogSchema);
