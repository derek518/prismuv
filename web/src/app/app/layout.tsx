import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Workspace Observatory',
  robots: { index: false, follow: false },
};

export default function AppWorkspaceLayout({ children }: { children: React.ReactNode }) {
  return children;
}
