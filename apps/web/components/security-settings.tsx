import { Button } from "@/components/ui/button";
import { FieldSeparator } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { SettingField } from "@/components/settings-field";
import { SettingsSection } from "@/components/settings-section";

export function SecuritySettings() {
	return (
		<SettingsSection description="Keep your account safe." title="Security">
			<SettingField
				description="Require a code when signing in."
				htmlFor="two-factor"
				label="Two-factor auth"
				orientation="horizontal"
			>
				<Switch defaultChecked id="two-factor" />
			</SettingField>
			<FieldSeparator />
			<SettingField
				description="Last changed 3 months ago."
				htmlFor="change-password"
				label="Password"
				orientation="horizontal"
			>
				<Button id="change-password" size="sm" type="button" variant="outline">
					Change
				</Button>
			</SettingField>
			<FieldSeparator />
			<SettingField
				description="Signed in on 3 devices."
				htmlFor="sign-out-sessions"
				label="Sessions"
				orientation="horizontal"
			>
				<Button
					id="sign-out-sessions"
					size="sm"
					type="button"
					variant="outline"
				>
					Sign out all
				</Button>
			</SettingField>
		</SettingsSection>
	);
}
