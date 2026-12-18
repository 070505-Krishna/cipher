import mongoose from 'mongoose';

const eventRegistrationSchema = new mongoose.Schema(
  {
    eventSlug: { type: String, required: true },
    eventTitle: { type: String, required: true },
    fullName: { type: String, default: '', trim: true },
    institutionType: {
      type: String,
      enum: ['uceou', 'other_college'],
      default: 'uceou',
    },
    collegeName: {
      type: String,
      trim: true,
      default: 'OUCE (Osmania University)',
    },
    rollNumber: { type: String, default: '', trim: true },
    email: { type: String, default: '', trim: true, lowercase: true },
    branch: { type: String, default: '', trim: true },
    yearOfStudy: { type: String, default: '', trim: true },
    customResponses: { type: mongoose.Schema.Types.Mixed, default: {} },
    checkedIn: { type: Boolean, default: false },
    paymentStatus: {
      type: String,
      enum: ['not_required', 'pending', 'verified', 'rejected'],
      default: 'not_required',
    },
    paymentNote: { type: String, default: '', trim: true },
    verifiedBy: { type: String, default: '', trim: true },
  },
  { timestamps: true }
);

export default mongoose.models.EventRegistration ||
  mongoose.model('EventRegistration', eventRegistrationSchema);
