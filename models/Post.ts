import { Schema, model, models, type Model } from "mongoose";
import { POST_TAGS, type PostTag } from "@/lib/catalog-types";

export interface PostDoc {
  id: string;
  title: string;
  excerpt: string;
  body: string;
  cover: string;
  tag: PostTag;
  readMinutes: number;
  published: boolean;
  publishedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const PostSchema = new Schema<PostDoc>(
  {
    id: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true },
    excerpt: { type: String, default: "" },
    body: { type: String, default: "" },
    cover: { type: String, default: "" },
    tag: { type: String, enum: POST_TAGS, default: "news" },
    readMinutes: { type: Number, default: 1, min: 1, max: 60 },
    published: { type: Boolean, default: false, index: true },
    publishedAt: { type: Date, default: () => new Date(), index: true },
  },
  { timestamps: true }
);

export const Post: Model<PostDoc> = (models.Post as Model<PostDoc>) || model<PostDoc>("Post", PostSchema);
