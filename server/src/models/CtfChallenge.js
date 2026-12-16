import mongoose from 'mongoose';

const ctfChallengeSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true },
    title: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['Web', 'Cryptography', 'Forensics', 'OSINT', 'Reverse', 'Pwn', 'Misc'],
      default: 'Cryptography',
    },
    difficulty: {
      type: String,
      enum: ['Easy', 'Medium', 'Hard'],
      default: 'Easy',
    },
    points: { type: Number, default: 100 },
    prompt: { type: String, required: true },
    hint: { type: String, default: '' },
    flag: { type: String, required: true },
  },
  { timestamps: true }
);

export default mongoose.models.CtfChallenge ||
  mongoose.model('CtfChallenge', ctfChallengeSchema);
