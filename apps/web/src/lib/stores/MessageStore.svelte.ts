export type MessageType = 'error' | 'success' | 'info';

export interface Message {
	id: number;
	type: MessageType;
	text: string;
}

class MessageStore {
	private nextId = 0;
	private messages = $state<Message[]>([]);

	public addMessage(type: MessageType, text: string, durationMs: number = 4000) {
		const id = this.nextId++;
		this.messages.push({ id, type, text });

		if (durationMs > 0) {
			setTimeout(() => {
				this.removeMessage(id);
			}, durationMs);
		}
	}

	public removeMessage(id: number) {
		this.messages = this.messages.filter((m) => m.id !== id);
	}

	public getMessages(): Message[] {
		return this.messages;
	}
}

export const messageStore = new MessageStore();
