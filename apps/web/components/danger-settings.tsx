import { Button } from "@/components/ui/button";
import { FieldSeparator } from "@/components/ui/field";
import { SettingField } from "@/components/settings-field";
import { SettingsSection } from "@/components/settings-section";

export function DangerSettings() {
	return (
		<SettingsSection
			description="Irreversible and destructive actions."
			title="Danger zone"
		>
			<SettingField
				description="Download a copy of your data."
				htmlFor="export-data"
				label="Export data"
				orientation="horizontal"
			>
				<Button id="export-data" size="sm" type="button" variant="outline">
					Export
				</Button>
			</SettingField>
			<FieldSeparator />
			<SettingField
				description="Remove your account and all its data."
				htmlFor="delete-account"
				label="Delete account"
				orientation="horizontal"
			>
				<Button
					id="delete-account"
					size="sm"
					type="button"
					variant="destructive"
				>
					Delete
				</Button>
			</SettingField>
		</SettingsSection>
	);
}
