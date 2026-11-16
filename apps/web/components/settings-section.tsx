import {
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { FieldGroup } from "@/components/ui/field";
import { DashboardCard } from "@/components/dashboard-card";

export function SettingsSection({
	title,
	description,
	children,
	...props
}: Omit<React.ComponentProps<typeof DashboardCard>, "title"> & {
	title: string;
	description: string;
}) {
	return (
		<DashboardCard {...props}>
			<CardHeader className="gap-0 border-b">
				<CardTitle>{title}</CardTitle>
				<CardDescription>{description}</CardDescription>
			</CardHeader>
			<CardContent className="flex-1 pt-(--card-spacing)">
				<FieldGroup className="gap-5">{children}</FieldGroup>
			</CardContent>
		</DashboardCard>
	);
}
