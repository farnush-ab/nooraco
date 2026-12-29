import { Schema, model, models, type Model } from "mongoose";

/** کارنامه‌ی پشتیبان‌گیری، آزمون بازیابی و بازیابی واقعی */
export interface BackupLogDoc {
  at: Date;
  kind: "backup" | "test" | "restore";
  ok: boolean;
  file: string;
  trigger: "daily" | "manual" | "safety" | "";
  counts: Record<string, number>;
  bytes: number;
  problems: string[];
  by: string;
}

const BackupLogSchema = new Schema<BackupLogDoc>({
  at: { type: Date, required: true, index: true },
  kind: { type: String, enum: ["backup", "test", "restore"], required: true },
  ok: { type: Boolean, required: true },
  file: { type: String, default: "" },
  trigger: { type: String, enum: ["daily", "manual", "safety", ""], default: "" },
  counts: { type: Schema.Types.Mixed, default: {} },
  bytes: { type: Number, default: 0 },
  problems: { type: [String], default: [] },
  by: { type: String, default: "" },
});

export const BackupLog: Model<BackupLogDoc> = (models.BackupLog as Model<BackupLogDoc>) || model<BackupLogDoc>("BackupLog", BackupLogSchema);
