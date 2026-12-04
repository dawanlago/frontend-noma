import type { ReactNode } from "react";
import ListHeader, { type ListHeaderBack } from "./ListHeader";

interface PageHeaderProps {
  title: string;
  description?: string;
  eyebrow?: string;
  actions?: ReactNode;
  back?: ListHeaderBack;
}

/** Mesmo cabeçalho das listagens (ícone, seção do menu, título e ações). */
export default function PageHeader({ title, description, eyebrow, actions, back }: PageHeaderProps) {
  return <ListHeader title={title} description={description} eyebrow={eyebrow} actions={actions} back={back} />;
}
