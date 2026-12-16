import mongoose from 'mongoose';

const resourceSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    track: {
      type: String,
      enum: ['Foundations', 'Web', 'Cryptography', 'Forensics', 'Reverse & Pwn', 'Blue Team'],
      required: true,
    },
    level: {
      type: String,
      enum: ['Beginner', 'Intermediate', 'Advanced'],
      default: 'Beginner',
    },
    kind: {
      type: String,
      enum: ['Lab Platform', 'Roadmap', 'Cheatsheet', 'Writeup', 'Toolkit'],
      default: 'Lab Platform',
    },
    description: { type: String, required: true },
    url: { type: String, required: true },
  },
  { timestamps: true }
);

export default mongoose.models.Resource || mongoose.model('Resource', resourceSchema);
