import mongoose from 'mongoose';

const memberApplicationSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    rollNumber: { type: String, required: true, trim: true },
    branch: { type: String, required: true, trim: true },
    yearOfStudy: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    phone: { type: String, trim: true, default: '' },
    githubOrHandle: { type: String, trim: true, default: '' },
    preferredTrack: { type: String, required: true },
    experienceLevel: {
      type: String,
      enum: ['Beginner', 'Intermediate', 'Competitive'],
      default: 'Beginner',
    },
    motivation: { type: String, required: true, trim: true },
    passwordHash: { type: String, default: '' },
    tokenVersion: { type: Number, default: 0 },
    failedLoginAttempts: { type: Number, default: 0 },
    lockUntil: { type: Date, default: null },
    status: {
      type: String,
      enum: ['pending', 'reviewed', 'accepted'],
      default: 'pending',
    },
  },
  { timestamps: true }
);

export default mongoose.models.MemberApplication ||
  mongoose.model('MemberApplication', memberApplicationSchema);
