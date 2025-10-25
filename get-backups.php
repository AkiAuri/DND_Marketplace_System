<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET');
header('Access-Control-Allow-Headers: Content-Type');

try {
    $backupDir = 'backup';
    $backups = [];
    
    if (!is_dir($backupDir)) {
        throw new Exception('Backup directory does not exist');
    }
    
    $files = scandir($backupDir);
    $dataBackups = [];
    
    // Find all data backup files
    foreach ($files as $file) {
        if (preg_match('/^data_backup_(\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2})\.json$/', $file, $matches)) {
            $timestamp = $matches[1];
            $tagsFile = "tags_backup_{$timestamp}.json";
            
            // Check if corresponding tags backup exists
            if (file_exists("{$backupDir}/{$tagsFile}")) {
                $dataBackups[] = [
                    'timestamp' => $timestamp,
                    'data_file' => $file,
                    'tags_file' => $tagsFile,
                    'data_size' => filesize("{$backupDir}/{$file}"),
                    'tags_size' => filesize("{$backupDir}/{$tagsFile}"),
                    'created' => filemtime("{$backupDir}/{$file}")
                ];
            }
        }
    }
    
    // Sort by creation time (newest first)
    usort($dataBackups, function($a, $b) {
        return $b['created'] - $a['created'];
    });
    
    // Format for display
    foreach ($dataBackups as $backup) {
        $totalSize = $backup['data_size'] + $backup['tags_size'];
        $sizeFormatted = $totalSize < 1024 ? "{$totalSize} B" : 
                        ($totalSize < 1048576 ? round($totalSize/1024, 1) . " KB" : 
                         round($totalSize/1048576, 1) . " MB");
        
        $backups[] = [
            'timestamp' => $backup['timestamp'],
            'display_name' => str_replace(['_', '-'], [' ', '/'], $backup['timestamp']) . ' UTC',
            'size' => $sizeFormatted,
            'created' => date('Y-m-d H:i:s', $backup['created'])
        ];
    }
    
    echo json_encode([
        'success' => true,
        'backups' => $backups,
        'count' => count($backups)
    ]);
    
} catch (Exception $e) {
    echo json_encode([
        'success' => false,
        'message' => $e->getMessage(),
        'backups' => []
    ]);
}
?>