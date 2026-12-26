'use client';
import { use } from 'react';
import { Workspace } from '../workspace.tsx';

export default function Page({ params }: { params: Promise<{ id: string }> }) { return <Workspace id={use(params).id} />; }
