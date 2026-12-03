import type { ReactNode } from "react";
import ListHeader from "./ListHeader";

interface PageHeaderProps {
  title: string;
  description?: string;
  eyebrow?: string;
  actions?: ReactNode;
}

/** Mesmo cabeçalho das listagens (ícone, seção do menu, título e ações). */
export default function PageHeader({ title, description, eyebrow, actions }: PageHeaderProps) {
  return <ListHeader title={title} description={description} eyebrow={eyebrow} actions={actions} />;
}
