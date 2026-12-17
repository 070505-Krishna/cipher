import mongoose from 'mongoose';

const collectFieldSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    label: { type: String, required: true },
    type: { type: String, enum: ['text', 'tel', 'email', 'select'], default: 'text' },
    required: { type: Boolean, default: false },
    enabled: { type: Boolean, default: true },
    options: [{ type: String }],
  },
  { _id: false }
);

const eventSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true },
    title: { type: String, required: true },
    category: {
      type: String,
      enum: [
        'Inauguration',
        'Guest Session',
        'Hackathon',
        'Workshop',
        'College Fest',
        'SOC Simulation',
        'CTF',
        'Project Showcase',
      ],
      required: true,
    },
    status: {
      type: String,
      enum: ['upcoming', 'past'],
      default: 'upcoming',
    },
    monthKey: { type: String, required: true }, // e.g. '2026-12'
    scheduledDate: { type: String, default: '' }, // e.g. '2026-12-19'
    dateLabel: { type: String, required: true },
    timeLabel: { type: String, default: '' },
    venue: { type: String, required: true },
    summary: { type: String, required: true },
    activities: [{ type: String }],
    tags: [{ type: String }],
    membershipScope: {
      type: String,
      enum: ['open', 'club_only'],
      default: 'open',
    },
    audienceScope: {
      type: String,
      enum: ['uceou_only', 'all_colleges'],
      default: 'all_colleges',
    },
    seatsTotal: { type: Number, default: 100 },
    seatsTaken: { type: Number, default: 0 },
    registrationUrl: { type: String, default: '' },
    collectFields: [collectFieldSchema],
    featured: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default mongoose.models.Event || mongoose.model('Event', eventSchema);
