<?php
/**
 * Database Configuration for Academixy
 * MySQL/MariaDB Connection using PDO
 */

class Database {
    private static $instance = null;
    private $conn;
    
    private $host;
    private $db_name;
    private $username;
    private $password;
    private $charset = 'utf8mb4';

    private function __construct() {
        // Use environment variables with fallbacks
        // For local development with XAMPP, use academixy_local
        // For production, use the production database
        $isLocal = true; // Default to local for development
        
        if (getenv('APP_ENV') === 'production') {
            $isLocal = false;
        } elseif (isset($_SERVER['HTTP_HOST'])) {
            $isLocal = (strpos($_SERVER['HTTP_HOST'], 'localhost') !== false ||
                       strpos($_SERVER['HTTP_HOST'], '127.0.0.1') !== false);
        }
        
        $this->host = getenv('DB_HOST') ?: 'localhost';
        $this->db_name = $isLocal ? 'academixy_local' : (getenv('DB_NAME') ?: 'sxndfomx_academixy');
        $this->username = $isLocal ? 'root' : (getenv('DB_USERNAME') ?: 'sxndfomx_academixy');
        $this->password = $isLocal ? '' : (getenv('DB_PASSWORD') ?: 'AcademixyFromIeosuia2026');
        
        $this->connect();
    }

    private function connect() {
        // For local XAMPP, always use empty password
        if ($this->host === 'localhost') {
            $this->password = '';
        }
        
        // Windows requires port - use 3307 for XAMPP MySQL to avoid conflict with system MySQL80 on 3306
        $dsn = "mysql:host={$this->host};port=3307;dbname={$this->db_name};charset={$this->charset}";
        
        $options = [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
            PDO::ATTR_TIMEOUT => 5
        ];
        
        // Add MySQL-specific options
        if (defined('PDO::MYSQL_ATTR_INIT_COMMAND')) {
            $options[PDO::MYSQL_ATTR_INIT_COMMAND] = "SET NAMES {$this->charset}";
        }
        
        // Set connection timeout
        if (defined('PDO::MYSQL_ATTR_CONNECT_TIMEOUT')) {
            $options[PDO::MYSQL_ATTR_CONNECT_TIMEOUT] = 5;
        }

        try {
            $this->conn = new PDO($dsn, $this->username, $this->password, $options);
            error_log("Database connected successfully to {$this->db_name} on port 3307");
            
            // Test connection with a simple query
            $this->conn->query("SELECT 1");
        } catch (PDOException $e) {
            error_log("Database Connection Error: " . $e->getMessage());
            throw new Exception("Database connection failed: " . $e->getMessage());
        } catch (Exception $e) {
            error_log("Database Error: " . $e->getMessage());
            throw $e;
        }
    }

    public static function getInstance() {
        if (self::$instance === null) {
            self::$instance = new self();
        }
        return self::$instance;
    }

    public function getConnection() {
        return $this->conn;
    }

    // Prevent cloning
    private function __clone() {}
    
    // Prevent unserialization
    public function __wakeup() {
        throw new Exception("Cannot unserialize singleton");
    }
}

// Helper function to get database connection
function getDB() {
    return Database::getInstance()->getConnection();
}
