import type { ActionType, RecommendationNodeData } from '../types';

interface FlowActions {
	updateNodeData: (nodeId: string, data: Record<string, unknown>) => void;
	deleteElements: (payload: { nodes?: { id: string }[] }) => void;
}

export function useRecommendationModal(flow: FlowActions) {
	let open = $state(false);
	let isEdit = $state(false);
	let nodeId: string | null = $state(null);

	let initialActionType: ActionType | null = $state(null);
	let initialRecommendationId: number | null = $state(null);

	function openForNew(id: string) {
		nodeId = id;
		isEdit = false;
		initialActionType = null;
		initialRecommendationId = null;
		open = true;
	}

	function openForEdit(id: string, data: RecommendationNodeData) {
		nodeId = id;
		isEdit = true;
		initialActionType = data.actionType ?? null;
		initialRecommendationId = data.recommendationId ?? null;
		open = true;
	}

	function confirm(result: {
		recommendationId: number;
		actionType: ActionType;
		displayName: string;
	}) {
		if (nodeId) {
			flow.updateNodeData(nodeId, {
				recommendationId: result.recommendationId,
				actionType: result.actionType,
				displayName: result.displayName
			});
		}
		open = false;
		nodeId = null;
	}

	function cancel() {
		if (nodeId && !isEdit) {
			flow.deleteElements({ nodes: [{ id: nodeId }] });
		}
		open = false;
		nodeId = null;
	}

	return {
		get open() {
			return open;
		},
		set open(v: boolean) {
			open = v;
		},
		get isEdit() {
			return isEdit;
		},
		get initialActionType() {
			return initialActionType;
		},
		get initialRecommendationId() {
			return initialRecommendationId;
		},
		openForNew,
		openForEdit,
		confirm,
		cancel
	};
}
