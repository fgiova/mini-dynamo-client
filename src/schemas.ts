export type DynamoDBTarget =
	| "PutItem"
	| "GetItem"
	| "DeleteItem"
	| "UpdateItem"
	| "Query"
	| "Scan"
	| "BatchWriteItem"
	| "BatchGetItem"
	| "TransactWriteItems"
	| "TransactGetItems";

export type ScalarAttributeType = "S" | "N" | "B";

export interface AttributeValue {
	S?: string;
	N?: string;
	B?: string;
	SS?: string[];
	NS?: string[];
	BS?: string[];
	M?: Record<string, AttributeValue>;
	L?: AttributeValue[];
	NULL?: boolean;
	BOOL?: boolean;
}

export type Key = Record<string, AttributeValue>;
export type ExpressionAttributeValues = Record<string, AttributeValue>;
export type ExpressionAttributeNames = Record<string, string>;

export interface Capacity {
	TableName?: string;
	CapacityUnits?: number;
	ReadCapacityUnits?: number;
	WriteCapacityUnits?: number;
	Table?: {
		ReadCapacityUnits?: number;
		WriteCapacityUnits?: number;
		CapacityUnits?: number;
	};
	LocalSecondaryIndexes?: Record<
		string,
		{
			ReadCapacityUnits?: number;
			WriteCapacityUnits?: number;
			CapacityUnits?: number;
		}
	>;
	GlobalSecondaryIndexes?: Record<
		string,
		{
			ReadCapacityUnits?: number;
			WriteCapacityUnits?: number;
			CapacityUnits?: number;
		}
	>;
}

export type ReturnConsumedCapacity = "INDEXES" | "TOTAL" | "NONE";
export type ReturnItemCollectionMetrics = "SIZE" | "NONE";
export type ReturnValues =
	| "NONE"
	| "ALL_OLD"
	| "UPDATED_OLD"
	| "ALL_NEW"
	| "UPDATED_NEW";
export type ConditionalOperator = "AND" | "OR";
export type Select =
	| "ALL_ATTRIBUTES"
	| "ALL_PROJECTED_ATTRIBUTES"
	| "SPECIFIC_ATTRIBUTES"
	| "COUNT";

// PutItem
export interface PutItemInput {
	TableName: string;
	Item: Record<string, AttributeValue>;
	ConditionExpression?: string;
	ExpressionAttributeNames?: ExpressionAttributeNames;
	ExpressionAttributeValues?: ExpressionAttributeValues;
	ReturnConsumedCapacity?: ReturnConsumedCapacity;
	ReturnItemCollectionMetrics?: ReturnItemCollectionMetrics;
	ReturnValues?: "NONE" | "ALL_OLD";
}

export interface PutItemOutput {
	Attributes?: Record<string, AttributeValue>;
	ConsumedCapacity?: Capacity;
	ItemCollectionMetrics?: {
		ItemCollectionKey?: Record<string, AttributeValue>;
		SizeEstimateRangeGB?: number[];
	};
}

// GetItem
export interface GetItemInput {
	TableName: string;
	Key: Key;
	ConsistentRead?: boolean;
	ExpressionAttributeNames?: ExpressionAttributeNames;
	ProjectionExpression?: string;
	ReturnConsumedCapacity?: ReturnConsumedCapacity;
}

export interface GetItemOutput {
	Item?: Record<string, AttributeValue>;
	ConsumedCapacity?: Capacity;
}

// DeleteItem
export interface DeleteItemInput {
	TableName: string;
	Key: Key;
	ConditionExpression?: string;
	ExpressionAttributeNames?: ExpressionAttributeNames;
	ExpressionAttributeValues?: ExpressionAttributeValues;
	ReturnConsumedCapacity?: ReturnConsumedCapacity;
	ReturnItemCollectionMetrics?: ReturnItemCollectionMetrics;
	ReturnValues?: "NONE" | "ALL_OLD";
}

export interface DeleteItemOutput {
	Attributes?: Record<string, AttributeValue>;
	ConsumedCapacity?: Capacity;
	ItemCollectionMetrics?: {
		ItemCollectionKey?: Record<string, AttributeValue>;
		SizeEstimateRangeGB?: number[];
	};
}

// UpdateItem
export interface UpdateItemInput {
	TableName: string;
	Key: Key;
	UpdateExpression?: string;
	ConditionExpression?: string;
	ExpressionAttributeNames?: ExpressionAttributeNames;
	ExpressionAttributeValues?: ExpressionAttributeValues;
	ReturnConsumedCapacity?: ReturnConsumedCapacity;
	ReturnItemCollectionMetrics?: ReturnItemCollectionMetrics;
	ReturnValues?: ReturnValues;
}

export interface UpdateItemOutput {
	Attributes?: Record<string, AttributeValue>;
	ConsumedCapacity?: Capacity;
	ItemCollectionMetrics?: {
		ItemCollectionKey?: Record<string, AttributeValue>;
		SizeEstimateRangeGB?: number[];
	};
}

// Query
export interface QueryInput {
	TableName: string;
	IndexName?: string;
	KeyConditionExpression?: string;
	FilterExpression?: string;
	ProjectionExpression?: string;
	ExpressionAttributeNames?: ExpressionAttributeNames;
	ExpressionAttributeValues?: ExpressionAttributeValues;
	Select?: Select;
	Limit?: number;
	ConsistentRead?: boolean;
	ScanIndexForward?: boolean;
	ExclusiveStartKey?: Key;
	ReturnConsumedCapacity?: ReturnConsumedCapacity;
}

export interface QueryOutput {
	Items?: Record<string, AttributeValue>[];
	Count?: number;
	ScannedCount?: number;
	LastEvaluatedKey?: Key;
	ConsumedCapacity?: Capacity;
}

// Scan
export interface ScanInput {
	TableName: string;
	IndexName?: string;
	FilterExpression?: string;
	ProjectionExpression?: string;
	ExpressionAttributeNames?: ExpressionAttributeNames;
	ExpressionAttributeValues?: ExpressionAttributeValues;
	Select?: Select;
	Limit?: number;
	ConsistentRead?: boolean;
	ExclusiveStartKey?: Key;
	Segment?: number;
	TotalSegments?: number;
	ReturnConsumedCapacity?: ReturnConsumedCapacity;
}

export interface ScanOutput {
	Items?: Record<string, AttributeValue>[];
	Count?: number;
	ScannedCount?: number;
	LastEvaluatedKey?: Key;
	ConsumedCapacity?: Capacity;
}

// BatchWriteItem
export interface WriteRequest {
	PutRequest?: {
		Item: Record<string, AttributeValue>;
	};
	DeleteRequest?: {
		Key: Key;
	};
}

export interface BatchWriteItemInput {
	RequestItems: Record<string, WriteRequest[]>;
	ReturnConsumedCapacity?: ReturnConsumedCapacity;
	ReturnItemCollectionMetrics?: ReturnItemCollectionMetrics;
}

export interface BatchWriteItemOutput {
	UnprocessedItems?: Record<string, WriteRequest[]>;
	ConsumedCapacity?: Capacity[];
	ItemCollectionMetrics?: Record<
		string,
		{
			ItemCollectionKey?: Record<string, AttributeValue>;
			SizeEstimateRangeGB?: number[];
		}[]
	>;
}

// BatchGetItem
export interface KeysAndAttributes {
	Keys: Key[];
	ConsistentRead?: boolean;
	ExpressionAttributeNames?: ExpressionAttributeNames;
	ProjectionExpression?: string;
}

export interface BatchGetItemInput {
	RequestItems: Record<string, KeysAndAttributes>;
	ReturnConsumedCapacity?: ReturnConsumedCapacity;
}

export interface BatchGetItemOutput {
	Responses?: Record<string, Record<string, AttributeValue>[]>;
	UnprocessedKeys?: Record<string, KeysAndAttributes>;
	ConsumedCapacity?: Capacity[];
}

// TransactWriteItems
export interface ConditionCheck {
	TableName: string;
	Key: Key;
	ConditionExpression: string;
	ExpressionAttributeNames?: ExpressionAttributeNames;
	ExpressionAttributeValues?: ExpressionAttributeValues;
	ReturnValuesOnConditionCheckFailure?: "ALL_OLD" | "NONE";
}

export interface Put {
	TableName: string;
	Item: Record<string, AttributeValue>;
	ConditionExpression?: string;
	ExpressionAttributeNames?: ExpressionAttributeNames;
	ExpressionAttributeValues?: ExpressionAttributeValues;
	ReturnValuesOnConditionCheckFailure?: "ALL_OLD" | "NONE";
}

export interface Delete {
	TableName: string;
	Key: Key;
	ConditionExpression?: string;
	ExpressionAttributeNames?: ExpressionAttributeNames;
	ExpressionAttributeValues?: ExpressionAttributeValues;
	ReturnValuesOnConditionCheckFailure?: "ALL_OLD" | "NONE";
}

export interface Update {
	TableName: string;
	Key: Key;
	UpdateExpression: string;
	ConditionExpression?: string;
	ExpressionAttributeNames?: ExpressionAttributeNames;
	ExpressionAttributeValues?: ExpressionAttributeValues;
	ReturnValuesOnConditionCheckFailure?: "ALL_OLD" | "NONE";
}

export interface TransactWriteItem {
	ConditionCheck?: ConditionCheck;
	Put?: Put;
	Delete?: Delete;
	Update?: Update;
}

export interface TransactWriteItemsInput {
	TransactItems: TransactWriteItem[];
	ClientRequestToken?: string;
	ReturnConsumedCapacity?: ReturnConsumedCapacity;
	ReturnItemCollectionMetrics?: ReturnItemCollectionMetrics;
}

export interface TransactWriteItemsOutput {
	ConsumedCapacity?: Capacity[];
	ItemCollectionMetrics?: Record<
		string,
		{
			ItemCollectionKey?: Record<string, AttributeValue>;
			SizeEstimateRangeGB?: number[];
		}[]
	>;
}

// TransactGetItems
export interface TransactGetItem {
	Get: {
		TableName: string;
		Key: Key;
		ExpressionAttributeNames?: ExpressionAttributeNames;
		ProjectionExpression?: string;
	};
}

export interface TransactGetItemsInput {
	TransactItems: TransactGetItem[];
	ReturnConsumedCapacity?: ReturnConsumedCapacity;
}

export interface TransactGetItemsOutput {
	Responses?: {
		Item?: Record<string, AttributeValue>;
	}[];
	ConsumedCapacity?: Capacity[];
}
