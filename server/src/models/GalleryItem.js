import mongoose from 'mongoose';

const galleryItemSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['Events & Talks', 'CTF & Labs', 'College Fest', 'Campus'],
      default: 'Campus',
    },
    dateLabel: { type: String, default: '' },
    caption: { type: String, default: '' },
    imageUrl: { type: String, required: true },
  },
  { timestamps: true }
);

export default mongoose.models.GalleryItem ||
  mongoose.model('GalleryItem', galleryItemSchema);
