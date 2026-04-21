import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  students: defineTable({
    name: v.string(),
    rollNo: v.string(),
    branch: v.string(),
    semester: v.string(),
  }),

  faculty: defineTable({
    facultyName: v.string(),
    subject: v.string(),
    facultyId: v.string(),
  }),

  feedback: defineTable({
    studentName: v.string(),
    facultyName: v.string(),
    subject: v.string(),
    rating: v.number(),
    comments: v.string(),
  }),
});