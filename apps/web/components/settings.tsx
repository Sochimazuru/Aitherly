import { Button } from "@/components/ui/button";
import { AppearanceSettings } from "@/components/appearance-settings";
import { DangerSettings } from "@/components/danger-settings";
import { NotificationSettings } from "@/components/notification-settings";
import { ProfileSettings } from "@/components/profile-settings";
import { SecuritySettings } from "@/components/security-settings";

export function Settings() {
	return (
		<div className="overflow-hidden border">
			<div className="grid grid-cols-1 gap-px bg-border lg:grid-cols-3">
				<ProfileSettings />
				<NotificationSettings />
				<AppearanceSettings />
				<SecuritySettings />
				<DangerSettings />
				<div className="flex flex-col gap-3 bg-background px-6 py-4 sm:flex-row sm:items-center sm:justify-between lg:col-span-3">
					<p className="text-muted-foreground text-sm">
						Changes apply to your account only.
					</p>
					<div className="flex gap-2">
						<Button type="button" variant="outline">
							Cancel
						</Button>
						<Button type="button">Save changes</Button>
					</div>
				</div>
			</div>
		</div>
	);
}
