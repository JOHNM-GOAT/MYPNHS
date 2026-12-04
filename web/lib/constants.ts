export const ROOM_TYPES = ['classroom', 'science_lab', 'ict_lab', 'speech_lab', 'gym', 'other'] as const;
export type RoomType = (typeof ROOM_TYPES)[number];

export const ROOM_TYPE_LABELS: Record<RoomType, string> = {
  classroom: 'Classroom',
  science_lab: 'Science Lab',
  ict_lab: 'ICT Lab',
  speech_lab: 'Speech Lab',
  gym: 'Gymnasium',
  other: 'Other',
};
