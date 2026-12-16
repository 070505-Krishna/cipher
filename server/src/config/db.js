import mongoose from 'mongoose';

/**
 * Connects to MongoDB when MONGO_URI is provided.
 * Allows local UI development even before a MongoDB instance is started.
 */
export async function connectDatabase(mongoUri) {
  if (!mongoUri) {
    console.warn('[cipher-db] MONGO_URI not set; running without database connection.');
    return false;
  }

  try {
    await mongoose.connect(mongoUri);
    console.log('[cipher-db] connected to MongoDB');
    return true;
  } catch (error) {
    console.warn(`[cipher-db] MongoDB connection skipped: ${error.message}`);
    return false;
  }
}
