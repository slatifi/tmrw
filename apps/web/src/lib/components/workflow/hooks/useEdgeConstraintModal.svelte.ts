import type { Edge } from '@xyflow/svelte';
import type { EdgeConstraint, DecisionEdgeData } from '../types';

interface FlowActions {
	getEdges: () => Edge[];
	updateEdge: (edgeId: string, data: Record<string, unknown>) => void;
	deleteElements: (payload: { edges?: { id: string }[] }) => void;
}

export function useEdgeConstraintModal(flow: FlowActions) {
	let open = $state(false);
	let edgeId: string | null = $state(null);

	let hasOtherEdges = $state(false);
	let hasExistingDefault = $state(false);
	let initialConstraint: EdgeConstraint | null = $state(null);

	function openForNew(id: string, sourceId: string) {
		const currentEdges = flow.getEdges();
		const otherOutgoing = currentEdges.filter((e: Edge) => e.source === sourceId && e.id !== id);
		edgeId = id;
		hasOtherEdges = otherOutgoing.length > 0;
		hasExistingDefault = otherOutgoing.some(
			(e: Edge) => (e.data as DecisionEdgeData | undefined)?.constraint?.isDefault
		);
		initialConstraint = null;
		open = true;
	}

	function openForEdit(edge: Edge) {
		const currentEdges = flow.getEdges();
		const otherOutgoing = currentEdges.filter(
			(e: Edge) => e.source === edge.source && e.id !== edge.id
		);
		edgeId = edge.id;
		hasOtherEdges = otherOutgoing.length > 0;
		hasExistingDefault = otherOutgoing.some(
			(e: Edge) => (e.data as DecisionEdgeData | undefined)?.constraint?.isDefault
		);
		initialConstraint = (edge.data as DecisionEdgeData | undefined)?.constraint ?? null;
		open = true;
	}

	function confirm(constraint: EdgeConstraint, label: string) {
		if (edgeId) {
			flow.updateEdge(edgeId, {
				data: { constraint } as Record<string, unknown>,
				label
			});
		}
		open = false;
		edgeId = null;
	}

	function cancel() {
		if (edgeId && !initialConstraint) {
			flow.deleteElements({ edges: [{ id: edgeId }] });
		}
		open = false;
		edgeId = null;
	}

	return {
		get open() {
			return open;
		},
		set open(v: boolean) {
			open = v;
		},
		get hasOtherEdges() {
			return hasOtherEdges;
		},
		get hasExistingDefault() {
			return hasExistingDefault;
		},
		get initialConstraint() {
			return initialConstraint;
		},
		openForNew,
		openForEdit,
		confirm,
		cancel
	};
}
