export type UserType = 'reader' | 'reporter';

export type LocationMode = 'local' | 'manual' | 'global';

export interface UserProfile {
  uid: string;
  phoneNumber?: string;
  email?: string;
  dob?: string;
  displayName: string;
  username: string; // @handle (original display)
  normalizedHandle?: string;
  originalHandle?: string;
  bio?: string;
  website?: string;
  address?: string; // Textual location
  photoURL?: string;
  bannerURL?: string;
  userType: UserType;
  role?: string;
  isAI?: boolean;
  reporterVerified?: boolean;
  creatorAccess?: boolean;
  postingEnabled?: boolean;
  onboardingCompleted?: boolean;
  reporterSince?: any;
  reporterBadge?: boolean | string;
  verificationStatus?: 'pending' | 'approved' | 'denied' | 'expired';
  isIncognito: boolean;
  isAnonymous: boolean; // For "Go Anonymous" feature
  location?: { 
    lat: number;
    lng: number;
  };
  city?: string;
  locationMode?: LocationMode;
  selectedCity?: string;
  topics?: string[];
  preferences?: UserPreferences;
  emergencySettings?: EmergencySettings;
  createdAt: any;
}

export interface UserPreferences {
  privacy: {
    isPrivate: boolean;
    whoCanComment: 'anyone' | 'followers' | 'none';
    showActivity: boolean;
  };
  notifications: {
    likes: boolean;
    comments: boolean;
    followers: boolean;
    nearbyAlerts: boolean;
    broadcastAlerts: boolean;
    pushEnabled: boolean;
  };
  appearance: {
    theme: 'dark' | 'light' | 'system';
    accentColor: string;
    fontScale: number;
    animationsEnabled: boolean;
  };
  feed: {
    nearbyRadius: number; // in km
    politicsFilter: boolean;
    verifiedOnly: boolean;
    nsfwFilter: boolean;
  };
}

export interface EmergencySettings {
  enabled: boolean;
  autoRecordVideo: boolean;
  autoRecordAudio: boolean;
  autoShareLocation: boolean;
  notifyNearby: boolean;
  notifyAuthorities: boolean;
  sosButtonEnabled: boolean;
  emergencyContacts: string[]; // UIDs or Phone numbers
}

export interface ReporterProfile {
  uid: string;
  trustScore: number;
  verifiedReports: number;
  accuracyRating: number;
  greenFlags: number;
  redFlags: number;
  earnings: number;
}

export interface ReporterAnalytics {
  uid: string;
  totalViews: number;
  totalLikes: number;
  totalComments: number;
  totalShares: number;
  totalSaves: number;
  engagementRate: number;
  followerGrowth: number;
  credibilityScore: number;
  verificationRate: number;
  greenFlagRatio: number;
  redFlagRatio: number;
  earningsEstimate: number;
  nearbyReach: number;
  globalReach: number;
  topPost?: {
    id: string;
    title: string;
    views: number;
  };
  topShort?: {
    id: string;
    title: string;
    views: number;
  };
  dailyViews: { date: string; views: number }[];
  dailyEngagement: { date: string; rate: number }[];
  updatedAt: any;
}

export type PostType = 'article' | 'text' | 'poll' | 'image' | 'video' | 'shorts' | 'community';

export interface AIMetadata {
  sources: string[];
  confidence: number; // 0 to 100
  verificationStatus: string;
  trendReason?: string;
}

export interface Post {
  postId: string;
  authorId: string;
  authorName?: string;
  authorPhoto?: string;
  authorType?: UserType;
  authorHandle?: string;
  authorNormalizedHandle?: string;
  authorOriginalHandle?: string;
  authorIsAnonymous?: boolean;
  isAI?: boolean;
  aiMetadata?: AIMetadata;
  type: PostType;
  title: string;
  content: string;
  mediaUrl?: string;
  location?: {
    lat: number;
    lng: number;
  };
  city?: string;
  timestamp: any;
  isVerified: boolean;
  confirmations: number;
  disputes: number;
  biasedCount: number;
  misinformationCount: number;
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  savesCount: number;
  viewsCount: number;
  greenFlags?: number;
  redFlags?: number;
  communityId?: string;
  communityName?: string;
  options?: string[]; // For polls
  votes?: Record<string, number>; // For polls
  misleadingStatus?: 'none' | 'misleading' | 'false';
  isMisleading?: boolean;
  moderationStatus?: 'none' | 'removed' | 'hidden';
  moderationReason?: string;
  commentsLocked?: boolean;
  moderationNotice?: string;
  visibilityReduction?: boolean;
}

export interface AIConversationMessage {
  id: string;
  role: 'admin' | 'ai';
  text: string;
  timestamp: any;
  status?: 'processing' | 'completed' | 'failed';
  action?: string;
}

export interface RegionalIntelligence {
  city: string;
  topInterests: string[];
  dislikedTopics: string[];
  engagementStats: {
    likes: number;
    comments: number;
    flags: number;
    saves: number;
  };
  trendingKeywords: string[];
  lastUpdate: any;
  tonePreference?: 'humorous' | 'informative' | 'serious' | 'GenZ';
}

export interface Community {
  communityId: string;
  name: string;
  description: string;
  topics: string[];
  membersCount: number;
  creatorId: string;
}

export type VoteType = 'verify' | 'dispute' | 'biased' | 'misinformation';
export type FlagType = 'green' | 'red';

export interface FlagVote {
  uid: string;
  postId: string;
  type: FlagType;
  timestamp: any;
}

export interface VerificationVote {
  uid: string;
  postId: string;
  vote: VoteType;
  timestamp: any;
}

export interface Like {
  uid: string;
  postId: string;
  timestamp: any;
}

export interface Save {
  uid: string;
  postId: string;
  timestamp: any;
}

export interface Comment {
  commentId: string;
  postId: string;
  authorId: string;
  authorName: string;
  authorHandle?: string;
  authorPhoto?: string;
  content: string;
  timestamp: any;
}

export type Role = 'admin' | 'moderator' | 'analyst' | 'ai_ops' | 'team_member';

export interface TeamMember {
  uid: string;
  username: string;
  role: Role;
  joinedAt: any;
  addedBy: string;
}

export interface ModerationLog {
  id: string;
  action: string;
  targetId: string;
  targetType: 'post' | 'comment' | 'user';
  actorId: string; // The admin/moderator/AI who took the action
  actorType: 'user' | 'ai';
  reason?: string;
  timestamp: any;
  details?: any;
}

export interface AICommand {
  id: string;
  command: string;
  payload: any;
  issuedBy: string;
  targetBotId: string; // e.g. 'castl_ai_reporter'
  status: 'pending' | 'executed' | 'failed';
  timestamp: any;
}

export interface TeamInvite {
  id: string;
  token: string;
  role: Role;
  createdBy: string;
  expiresAt: any;
  used: boolean;
  usedBy?: string;
}

export interface AdminRole {
  uid: string;
  username: string;
  normalizedHandle: string;
  originalHandle: string;
  role: 'founder' | 'admin' | 'ai_moderator' | 'moderator' | 'reporter' | 'reader';
  aiAccess: boolean;
  moderationAccess: boolean;
  fullControl: boolean;
  createdAt: any;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: any;
}

export interface ReporterApplication {
  id: string;
  uid: string;
  username: string;
  email: string;
  answers: string[];
  submittedAt: any;
  expiresAt: any;
  status: 'pending' | 'approved' | 'denied' | 'expired';
  reviewerAction?: string | null;
  token: string;
}
