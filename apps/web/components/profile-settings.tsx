"use client";
import { useEffect, useState } from "react";
import {
	Avatar,
	AvatarFallback,
	AvatarImage,
} from "@/components/ui/avatar";
import { FieldSeparator } from "@/components/ui/field";
import {
	InputGroup,
	InputGroupAddon,
	InputGroupInput,
	InputGroupText,
} from "@/components/ui/input-group";
import { SettingField } from "@/components/settings-field";
import { SettingsSection } from "@/components/settings-section";
import { UserIcon, AtSignIcon } from "lucide-react";

const defaultSrc = "https://github.com/shabanhr.png";

export function ProfileSettings() {
	return (
		<SettingsSection
			className="lg:col-span-2"
			description="How you appear to teammates."
			title="Profile"
		>
			<SettingField
				description="Click to upload a square image, at least 256px."
				htmlFor="avatar"
				label="Avatar"
				orientation="horizontal"
			>
				<div className="flex shrink-0">
					<SettingsAvatar />
				</div>
			</SettingField>
			<FieldSeparator />
			<SettingField
				description="Used in comments, invoices, and the sidebar."
				htmlFor="display-name"
				label="Display name"
			>
				<InputGroup>
					<InputGroupAddon>
						<UserIcon aria-hidden className="size-4" />
					</InputGroupAddon>
					<InputGroupInput
						autoComplete="name"
						defaultValue="Shaban Haider"
						id="display-name"
					/>
				</InputGroup>
			</SettingField>
			<FieldSeparator />
			<SettingField
				description="Sign-in and billing receipts go here."
				htmlFor="email"
				label="Email"
			>
				<InputGroup>
					<InputGroupAddon>
						<AtSignIcon aria-hidden className="size-4" />
					</InputGroupAddon>
					<InputGroupInput
						autoComplete="email"
						defaultValue="shaban@efferd.com"
						id="email"
						type="email"
					/>
				</InputGroup>
			</SettingField>
			<FieldSeparator />
			<SettingField
				description="Your public profile link."
				htmlFor="slug"
				label="Slug"
			>
				<InputGroup>
					<InputGroupAddon>
						<InputGroupText>efferd.com/</InputGroupText>
					</InputGroupAddon>
					<InputGroupInput
						autoComplete="slug"
						defaultValue="shaban"
						id="slug"
					/>
				</InputGroup>
			</SettingField>
		</SettingsSection>
	);
}

function SettingsAvatar() {
	const [src, setSrc] = useState(defaultSrc);

	useEffect(() => {
		if (!src.startsWith("blob:")) {
			return;
		}
		return () => URL.revokeObjectURL(src);
	}, [src]);

	return (
		<label className="group/avatar relative inline-flex cursor-pointer rounded-full outline-none focus-within:ring-3 focus-within:ring-ring/50">
			<input
				accept="image/*"
				aria-label="Change photo"
				className="sr-only"
				id="avatar"
				onChange={(event) => {
					const file = event.target.files?.[0];
					if (!file) {
						return;
					}
					setSrc(URL.createObjectURL(file));
				}}
				type="file"
			/>
			<Avatar className="size-12 hover:opacity-50">
				<AvatarImage alt="" src={src} />
				<AvatarFallback>SH</AvatarFallback>
			</Avatar>
		</label>
	);
}
