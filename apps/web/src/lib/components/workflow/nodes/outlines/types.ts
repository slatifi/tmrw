export interface BaseOutline {
	draggable?: boolean;
	onDragStart?: (event: DragEvent) => void;
	scale?: number;
	className?: string;
	error?: boolean;
}
