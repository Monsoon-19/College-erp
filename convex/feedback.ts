import { mutation } from "./_generated/server";
import { v } from "convex/values";

export const submitFeedback = mutation({
  args: {
    studentName: v.string(),
    facultyName: v.string(),
    subject: v.string(),
    rating: v.number(),
    comments: v.string(),
  },

  handler: async (ctx, args) => {
    await ctx.db.insert("feedback", args);
  },
});