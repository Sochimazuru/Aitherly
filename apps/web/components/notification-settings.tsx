import { Fragment } from "react";
import { FieldSeparator } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { SettingField } from "@/components/settings-field";
import { SettingsSection } from "@/components/settings-section";

const notifications = [
	{
		id: "product-updates",
		label: "Product updates",
		description: "New features and release notes.",
		defaultChecked: true,
	},
	{
		id: "weekly-digest",
		label: "Weekly digest",
		description: "A Monday summary of activity.",
		defaultChecked: true,
	},
	{
		id: "mentions",
		label: "Mentions",
		description: "When someone @mentions you.",
		defaultChecked: true,
	},
	{
		id: "billing-alerts",
		label: "Billing alerts",
		description: "Failed payments and renewals.",
		defaultChecked: false,
	},
] as const;

export function NotificationSettings() {
	return (
		<SettingsSection
			description="Choose what we email you."
			title="Notifications"
		>
			{notifications.map((item, index) => (
				<Fragment key={item.id}>
					{index > 0 && <FieldSeparator />}
					<SettingField
						description={item.description}
						htmlFor={item.id}
						label={item.label}
						orientation="horizontal"
					>
						<Switch defaultChecked={item.defaultChecked} id={item.id} />
					</SettingField>
				</Fragment>
			))}
		</SettingsSection>
	);
}
