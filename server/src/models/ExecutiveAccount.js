import mongoose from 'mongoose';

const executiveAccountSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, unique: true, trim: true, lowercase: true },
    name: { type: String, required: true, trim: true },
    role: { type: String, required: true, trim: true },
    photoUrl: { type: String, default: '' },
    passwordHash: { type: String, required: true },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.models.ExecutiveAccount ||
  mongoose.model('ExecutiveAccount', executiveAccountSchema);
