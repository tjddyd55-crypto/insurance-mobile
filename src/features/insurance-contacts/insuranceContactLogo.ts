import { insurerLogoUrl } from '../insurer-sites/insurerSitesModel';
import type { InsurerSite } from '../insurer-sites/types';

const aliases: Record<string, string> = {
  aia: 'aia생명', aia생명보험: 'aia생명', 에이아이에이생명: 'aia생명', 에이아이에이생명보험: 'aia생명',
  kb손해보험: 'kb손보', db손해보험: 'db손보', 농협손해보험: '농협손보',
  nh농협손해보험: '농협손보', nh농협손보: '농협손보', 롯데손해보험: '롯데손보',
  한화손해보험: '한화손보', 하나손해보험: '하나손보', 라이나손해보험: '라이나손보',
  삼성화재해상보험: '삼성화재', 현대해상화재보험: '현대해상',
  메리츠화재해상보험: '메리츠화재', 흥국화재해상보험: '흥국화재',
  미래에셋생명: '미래에셋', 미래에셋생명보험: '미래에셋',
  nh농협생명: '농협생명', db생명보험: 'db생명', kb라이프생명: 'kb라이프',
  kb라이프생명보험: 'kb라이프', 카디프생명보험: '카디프생명', bnp파리바카디프생명: '카디프생명',
  에이비엘생명: 'abl생명', 아이엠라이프: 'im라이프', 처브라이프생명: '처브생명',
  메트라이프생명: '메트라이프',
  신한라이프생명: '신한라이프',
  ibk연금보험: 'ibk연금',
  mg손해보험: 'mg손보',
  예별손해보험: 'mg손보',
  예별손보: 'mg손보',
  '에별솔해(mg)': 'mg손보',
}

function insurerKey(name: string): string {
  const normalized = name.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, '');
  return aliases[normalized] ?? normalized;
}

export function insuranceNewsletterLogo(name: string, sites: readonly InsurerSite[]): string | null {
  const key = insurerKey(name);
  if (!key || key === 'im라이프') return null;
  const matches = sites.filter(item => item.isActive && insurerKey(item.name) === key);
  return matches.length === 1 ? insurerLogoUrl(matches[0].logoPath) : null;
}

export function insuranceContactLogo(name: string, sites: readonly InsurerSite[]): string | null {
  const key = insurerKey(name.replace(/\s+일반\s*$/, ''));
  if (!key || key === 'im라이프') return null;

  if (key === 'mg손보') return insurerLogoUrl('/assets/insurers/yebyeol_insurance.png');
  const site = sites.find((item) => item.isActive && insurerKey(item.name) === key);
  const path = site?.logoPath || (key === '라이나손보' ? '/assets/insurers/lina_insurance.png' : '');
  return insurerLogoUrl(path);
}
