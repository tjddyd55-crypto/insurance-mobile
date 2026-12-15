export const workDashboardQueryKeys = {
  all: ['work-dashboard'] as const,
  summary: (userId: string) => [...workDashboardQueryKeys.all, 'summary', userId] as const,
};