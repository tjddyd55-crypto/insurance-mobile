import type { AuthUser } from '../../api/authApi';

type Viewer = Pick<AuthUser, 'id' | 'gaId' | 'role' | 'teamId' | 'companyId'>;

export const workDashboardQueryKeys = {
  all: ['work-dashboard'] as const,
  summary: (viewer: Viewer | null) => [
    ...workDashboardQueryKeys.all, 'summary', viewer?.id, viewer?.gaId,
    viewer?.role, viewer?.teamId, viewer?.companyId,
  ] as const,
};
