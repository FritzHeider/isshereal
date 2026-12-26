import React from 'react';
import { PageHead } from '@/components/direct/Kit';

/**
 * The header band shared by the four free tools. A thin wrapper over
 * PageHead that fills in the breadcrumb trail (Home / Free tools / this tool)
 * so every tool opens the same way.
 */
export function ToolOpening({
  id,
  tool,
  title,
  lede,
  pill = 'Free tool · No sign-up',
}: {
  id: string;
  /** Short name of the tool, used as the last breadcrumb. */
  tool: string;
  title: React.ReactNode;
  lede: React.ReactNode;
  pill?: React.ReactNode;
}) {
  return (
    <PageHead
      id={id}
      crumbs={[{ label: 'Home', href: '/' }, { label: 'Free tools', href: '/#tools' }, { label: tool }]}
      pill={pill}
      title={title}
      lede={lede}
    />
  );
}
