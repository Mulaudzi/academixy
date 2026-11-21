<?php

final class JsonTextField {
    private const FLAGS = JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR;

    /**
     * Store a user-facing text field safely in a JSON-backed column.
     * Strings are deliberately encoded as JSON strings; arrays/objects retain
     * their structured JSON representation for compatible API callers.
     */
    public static function encodeNullable($value): ?string {
        if ($value === null || $value === '') return null;
        return json_encode($value, self::FLAGS);
    }

    /**
     * Convert JSON-string storage back to the plain text expected by forms.
     * Structured legacy JSON remains unchanged rather than being flattened.
     */
    public static function decodeText($value) {
        if (!is_string($value) || $value === '') return $value;
        $decoded = json_decode($value, true);
        return json_last_error() === JSON_ERROR_NONE && is_string($decoded) ? $decoded : $value;
    }
}
