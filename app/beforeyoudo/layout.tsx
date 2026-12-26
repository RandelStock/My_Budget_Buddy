import type { ReactNode } from 'react';
import './byd.css';

export const metadata = { title: 'BeforeYouDo · Budget Buddy', icons: '/app/logo.svg' };
export default function Layout({ children }: { children: ReactNode }) { return <div className="byd">{children}</div>; }
