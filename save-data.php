<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

// Handle preflight OPTIONS request
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    try {
        $input = json_decode(file_get_contents('php://input'), true);

        if (!isset($input['cities']) || !isset($input['tags'])) {
            throw new Exception('Invalid data format - missing cities or tags');
        }

        $cities = $input['cities'];
        $tags = $input['tags'];

        // Validate JSON structure
        if (!is_array($cities) || !is_object($tags)) {
            throw new Exception('Invalid data structure');
        }

        // Create backup files first
        $timestamp = date('Y-m-d_H-i-s');
        if (file_exists('data.json')) {
            copy('data.json', "backup/data_backup_{$timestamp}.json");
        }
        if (file_exists('tags.json')) {
            copy('tags.json', "backup/tags_backup_{$timestamp}.json");
        }

        // Save cities
        $citiesJson = json_encode($cities, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
        $citiesResult = file_put_contents('data.json', $citiesJson);

        // Save tags
        $tagsJson = json_encode($tags, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
        $tagsResult = file_put_contents('tags.json', $tagsJson);

        if ($citiesResult === false || $tagsResult === false) {
            throw new Exception('Failed to write files to disk');
        }

        // Log the change
        $logEntry = [
            'timestamp' => date('Y-m-d H:i:s'),
            'user' => 'AkiAuri',
            'action' => 'data_saved',
            'cities_count' => count($cities),
            'tags_count' => count($tags),
            'backup_created' => $timestamp
        ];

        file_put_contents('admin_log.json', json_encode($logEntry) . "\n", FILE_APPEND | LOCK_EX);

        echo json_encode([
            'success' => true,
            'message' => 'Data saved successfully',
            'timestamp' => date('Y-m-d H:i:s'),
            'backup_created' => $timestamp
        ]);

    } catch (Exception $e) {
        http_response_code(500);
        echo json_encode([
            'success' => false,
            'message' => 'Error: ' . $e->getMessage()
        ]);
    }
} else {
    http_response_code(405);
    echo json_encode([
        'success' => false,
        'message' => 'Method not allowed. Use POST.'
    ]);
}
?>