import mongoose from 'mongoose';

const eventRegistrationSchema = new mongoose.Schema(
  {
    eventSlug: { type: String, required: true },
    eventTitle: { type: String, required: true },
    fullName: { type: String, required: true, trim: true },
    institutionType: {
      type: String,
      enum: ['uceou', 'other_college'],
      default: 'uceou',
    },
    collegeName: {
      type: String,
      trim: true,
      default: 'UCEOU (Osmania University)',
    },
    rollNumber: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    branch: { type: String, required: true, trim: true },
    yearOfStudy: { type: String, required: true, trim: true },
    customResponses: { type: mongoose.Schema.Types.Mixed, default: {} },
    checkedIn: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default mongoose.models.EventRegistration ||
  mongoose.model('EventRegistration', eventRegistrationSchema);
