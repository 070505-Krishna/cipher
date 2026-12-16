import mongoose from 'mongoose';

const announcementSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    badge: { type: String, default: 'NOTICE' },
    summary: { type: String, required: true },
    dateLabel: { type: String, required: true },
    pinned: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default mongoose.models.Announcement ||
  mongoose.model('Announcement', announcementSchema);
