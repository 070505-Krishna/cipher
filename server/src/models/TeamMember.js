import mongoose from 'mongoose';

const teamMemberSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    role: { type: String, required: true, trim: true },
    group: {
      type: String,
      enum: ['faculty', 'executive', 'steering', 'operations', 'tech'],
      required: true,
    },
    track: { type: String, default: '' },
    department: { type: String, default: 'OUCE' },
    bio: { type: String, default: '' },
    photoUrl: { type: String, default: '' },
    github: { type: String, default: '' },
    linkedin: { type: String, default: '' },
    order: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export default mongoose.models.TeamMember || mongoose.model('TeamMember', teamMemberSchema);
