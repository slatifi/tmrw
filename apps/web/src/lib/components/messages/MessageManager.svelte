<script lang="ts">
	import { fly, fade } from 'svelte/transition';

	import XIcon from '@lucide/svelte/icons/x';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import CircleXIcon from '@lucide/svelte/icons/circle-x';
	import InfoIcon from '@lucide/svelte/icons/info';

	import { cn } from '$lib/utils';
	import { messageStore } from '$lib/stores/MessageStore.svelte';
</script>

<div
	class="pointer-events-none absolute inset-x-0 top-0 z-[100] flex flex-col items-center gap-2 p-4"
>
	{#each messageStore.getMessages() as message (message.id)}
		<div
			class={cn(
				'pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-md border px-4 py-3 shadow-md',
				message.type === 'error'
					? 'border-red-500/30 bg-red-50 text-destructive'
					: message.type === 'success'
						? 'border-green-500/30 bg-green-50 text-green-700'
						: 'border-border bg-card text-card-foreground'
			)}
			in:fly={{ y: -40, duration: 300 }}
			out:fade={{ duration: 200 }}
		>
			{#if message.type === 'error'}
				<CircleXIcon class="h-4 w-4 flex-shrink-0" />
			{:else if message.type === 'success'}
				<CircleCheckIcon class="h-4 w-4 flex-shrink-0" />
			{:else}
				<InfoIcon class="h-4 w-4 flex-shrink-0" />
			{/if}
			<span class="flex-1 text-sm">{message.text}</span>
			<button
				class="flex-shrink-0 rounded p-0.5 opacity-60 transition-opacity hover:opacity-100"
				onclick={() => messageStore.removeMessage(message.id)}
			>
				<XIcon class="h-3.5 w-3.5" />
			</button>
		</div>
	{/each}
</div>
