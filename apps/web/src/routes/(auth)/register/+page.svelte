<script lang="ts">
	import { signUp } from '$lib/auth';
	import { goto } from '$app/navigation';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import LoaderCircleIcon from '@lucide/svelte/icons/loader-circle';

	let name = $state<string>('');
	let email = $state<string>('');
	let password = $state<string>('');
	let confirm = $state<string>('');
	let validation = $state<{
		name?: string;
		email?: string;
		password?: string;
		confirm?: string;
	}>({});
	let error = $state<string | undefined>(undefined);
	let loading = $state<boolean>(false);

	async function handleSubmit(event: Event) {
		event.preventDefault();
		validation = {};

		if (typeof email !== 'string' || !email.includes('@') || !email.includes('.')) {
			validation = { ...validation, email: 'Please enter a valid email address.' };
		}

		// Validate name
		if (typeof name !== 'string' || name.trim() === '' || name.length < 3) {
			validation = { ...validation, name: 'Name must be at least 3 characters long.' };
		}

		// Validate password
		if (typeof password !== 'string' || password.length < 8) {
			validation = { ...validation, password: 'Password must be at least 8 characters long.' };
		}

		// Validate confirm password
		if (password !== confirm) {
			validation = { ...validation, confirm: 'Passwords do not match.' };
		}

		if (Object.keys(validation).length > 0) {
			return;
		}

		// Login with Better Auth
		loading = true;
		const result = await signUp.email({ name, email, password });
		if (result.error) {
			error = result.error.message;
			loading = false;
			return;
		}

		goto('/login?registered=true');
	}
</script>

<Card.Root class="mx-auto w-full max-w-sm">
	<Card.Header>
		<Card.Title class="text-2xl">Register</Card.Title>
		<Card.Description>Please fill in your details below to sign up</Card.Description>
	</Card.Header>
	<Card.Content>
		{#if error}
			<div class="mb-5 rounded-md bg-destructive/10 p-4 text-sm text-destructive">
				{error}
			</div>
		{/if}
		<form onsubmit={handleSubmit}>
			<div class="grid gap-4">
				<div class="grid gap-2">
					<Label>Name</Label>
					<Input
						name="name"
						type="text"
						placeholder="John Doe"
						bind:value={name}
						required
						disabled={loading}
					/>
					{#if validation?.name}
						<span class="text-sm text-destructive">{validation.name}</span>
					{/if}
				</div>
				<div class="grid gap-2">
					<Label>Email</Label>
					<Input
						name="email"
						type="email"
						placeholder="me@example.com"
						bind:value={email}
						required
						disabled={loading}
					/>
					{#if validation?.email}
						<span class="text-sm text-destructive">{validation.email}</span>
					{/if}
				</div>
				<div class="grid gap-2">
					<div class="flex items-center">
						<Label>Password</Label>
					</div>
					<Input
						name="password"
						type="password"
						bind:value={password}
						required
						disabled={loading}
					/>
					{#if validation?.password}
						<span class="text-sm text-destructive">{validation.password}</span>
					{/if}
				</div>
				<div class="grid gap-2">
					<div class="flex items-center">
						<Label>Confirm Password</Label>
					</div>
					<Input name="confirm" type="password" bind:value={confirm} required disabled={loading} />
					{#if validation?.confirm}
						<span class="text-sm text-destructive">{validation.confirm}</span>
					{/if}
				</div>
				<Button type="submit" class="w-full">
					{#if loading}
						<LoaderCircleIcon class="animate-spin" />
					{:else}
						Register
					{/if}
				</Button>
			</div>
		</form>
		<div class="mt-6 flex items-center justify-center gap-2">
			<span class="text-sm text-muted-foreground">Already have an account?</span>
			<Button variant="link" href="/login" class="px-0">Login</Button>
		</div>
	</Card.Content>
</Card.Root>
