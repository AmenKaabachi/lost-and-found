
import mongoose from "mongoose";

export const connectDB = async () => {
  const uri = process.env.MONGO_URI;

  if (!uri) {
    throw new Error("MONGO_URI is required");
  }

  try {
    await mongoose.connect(uri, {
      dbName: "main",
    });

    console.log("MongoDB Atlas Connected");
    return mongoose;
  } catch (error) {
    console.error("MongoDB connection failed:", error);
    throw error;
  }
};
