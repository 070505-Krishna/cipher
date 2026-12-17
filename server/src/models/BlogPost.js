import mongoose from 'mongoose';

const blogPostSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true, trim: true },
    title: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['Event Report', 'Technical Writeup', 'Research', 'Club Update'],
      default: 'Event Report',
    },
    authorName: { type: String, default: 'Cipher Club Editorial' },
    authorRole: { type: String, default: 'Executive Committee · OUCE' },
    dateLabel: { type: String, required: true },
    coverImage: { type: String, default: '' },
    summary: { type: String, required: true },
    content: { type: String, required: true },
    tags: [{ type: String }],
    published: { type: Boolean, default: true },
    featured: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default mongoose.models.BlogPost || mongoose.model('BlogPost', blogPostSchema);
