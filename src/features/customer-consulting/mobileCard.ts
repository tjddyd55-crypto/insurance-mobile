import { apiRequest, resolveApiUrl } from '../../api/client';

export const fields = {
  hero_display_eyebrow: '상단 문구',
  hero_display_title: '표시 이름',
  hero_display_subtitle: '보조 문구',
  headline: '한 줄 소개',
  bio: '자기소개',
  career_text: '경력',
  public_phone: '공개 전화번호',
  public_email: '공개 이메일',
  public_fax: '공개 팩스',
  kakao_link: '카카오톡 링크',
} as const;
export const switches = {
  hero_display_eyebrow_visible: '상단 문구 표시',
  hero_display_title_visible: '표시 이름 사용',
  hero_display_subtitle_visible: '보조 문구 표시',
  show_public_phone: '전화번호 표시',
  show_public_email: '이메일 표시',
  show_public_fax: '팩스 표시',
  show_kakao: '카카오톡 표시',
  allow_consultation: '상담 신청 허용',
  is_published: '명함 공개',
} as const;
export const themes = ['classic', 'brand', 'premium'] as const;
export type Theme = (typeof themes)[number];
export type Changes = Partial<
  { profile_theme: Theme } & Record<keyof typeof fields, string> & Record<keyof typeof switches, boolean>
>;
export type Owner = {
  profile: Changes & { created_at?: string; public_slug: string; updated_at: string };
  user: { displayName: string };
  profilePhotoUrl: string | null;
  businessCardFrontUrl: string | null;
  publicUrl: string;
};
const endpoint = '/api/me/public-profile';
export function readCard(token: string) {
  return apiRequest<Owner>(endpoint, { token });
}
export function cardLink(owner: Owner) {
  const slug = owner.profile.public_slug?.trim();
  if (!owner.profile.is_published || !slug) return null;
  const path = '/fc/' + encodeURIComponent(slug);
  return owner.publicUrl?.startsWith('https://') && owner.publicUrl.endsWith(path)
    ? owner.publicUrl
    : resolveApiUrl(path);
}
export async function updateCard(token: string, owner: Owner, changes: Changes) {
  const latest = await readCard(token);
  if (
    latest.profile.updated_at !== owner.profile.updated_at ||
    latest.profile.public_slug !== owner.profile.public_slug
  )
    throw Error('다른 화면에서 명함이 변경되었습니다. 편집을 닫고 다시 확인해 주세요.');
  return apiRequest<{ profile: Owner['profile'] }>(endpoint, {
    method: 'PATCH',
    body: JSON.stringify(changes),
    token,
  });
}
