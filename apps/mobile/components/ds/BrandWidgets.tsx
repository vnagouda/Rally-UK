import { Image } from "react-native";
import { avatars, badges, type AvatarName, type BadgeName } from "../../assets";

export function SkillBadgeImage({
  level,
  size = 28,
}: {
  level: number;
  size?: number;
}) {
  const clamped = Math.min(7, Math.max(1, Math.round(level || 4)));
  const key = `level-${clamped}` as BadgeName;
  return (
    <Image
      source={badges[key]}
      style={{ width: size, height: size }}
      resizeMode="contain"
      accessibilityLabel={`Level ${clamped}`}
    />
  );
}

export function ReliabilityBadgeImage({
  pct,
  status,
  size = 24,
}: {
  pct?: number;
  status?: string;
  size?: number;
}) {
  let key: BadgeName = "reliability-new";
  if (status !== "NEW" && pct !== undefined) {
    if (pct >= 90) {
      key = "reliability-very-reliable";
    } else {
      key = "reliability-reliable";
    }
  }
  return (
    <Image
      source={badges[key]}
      style={{ width: size, height: size }}
      resizeMode="contain"
      accessibilityLabel={`Reliability ${pct ?? 100}%`}
    />
  );
}

const AVATAR_KEYS: AvatarName[] = [
  "avatar-01",
  "avatar-02",
  "avatar-03",
  "avatar-04",
  "avatar-05",
  "avatar-06",
  "avatar-07",
  "avatar-08",
  "avatar-09",
  "avatar-10",
  "avatar-11",
  "avatar-12",
];

export function BrandAvatar({
  userId,
  size = 42,
}: {
  userId: string;
  size?: number;
}) {
  let hash = 0;
  for (let i = 0; i < userId.length; i++) {
    hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  }
  const key = AVATAR_KEYS[hash % AVATAR_KEYS.length]!;
  return (
    <Image
      source={avatars[key]}
      style={{ width: size, height: size, borderRadius: size / 2 }}
      resizeMode="cover"
    />
  );
}
