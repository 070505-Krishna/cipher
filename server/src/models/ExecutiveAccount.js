import mongoose from 'mongoose';

const executiveAccountSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, unique: true, trim: true, lowercase: true },
    name: { type: String, required: true, trim: true },
    role: { type: String, required: true, trim: true },
    photoUrl: { type: String, default: '' },
    passwordHash: { type: String, required: true },
    active: { type: Boolean, default: true },
    mustChangePassword: { type: Boolean, default: false },
    tokenVersion: { type: Number, default: 0 },
    failedLoginAttempts: { type: Number, default: 0 },
    lockUntil: { type: Date, default: null },
  },
  { timestamps: true }
);

export default mongoose.models.ExecutiveAccount ||
  mongoose.model('ExecutiveAccount', executiveAccountSchema);
