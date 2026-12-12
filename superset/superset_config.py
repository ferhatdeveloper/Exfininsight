# EXFIN Insight - Apache Superset Configuration
# -*- coding: utf-8 -*-

import os
from flask_appbuilder.security.manager import AUTH_DB
from datetime import timedelta

# ==============================================================================
# BASIC CONFIGURATION
# ==============================================================================

# Flask Secret Key (değiştirin!)
SECRET_KEY = os.environ.get('SUPERSET_SECRET_KEY', 'CHANGE-THIS-TO-A-RANDOM-SECRET-KEY')

# Flask-WTF flag for CSRF
WTF_CSRF_ENABLED = True

# Add endpoints that need to be exempt from CSRF protection
WTF_CSRF_EXEMPT_LIST = []

# ==============================================================================
# DATABASE CONFIGURATION
# ==============================================================================

# Superset metadata database
SQLALCHEMY_DATABASE_URI = os.environ.get('DATABASE_URL') or \
    'postgresql://superset:superset@localhost:5432/superset'

# Connection pool settings
SQLALCHEMY_POOL_SIZE = 10
SQLALCHEMY_MAX_OVERFLOW = 20
SQLALCHEMY_POOL_TIMEOUT = 30

# ==============================================================================
# CACHE CONFIGURATION (Redis)
# ==============================================================================

CACHE_CONFIG = {
    'CACHE_TYPE': 'redis',
    'CACHE_DEFAULT_TIMEOUT': 300,  # 5 dakika
    'CACHE_KEY_PREFIX': 'exfin_',
    'CACHE_REDIS_URL': os.environ.get('REDIS_URL', 'redis://localhost:6379/0')
}

# Data cache for queries
DATA_CACHE_CONFIG = {
    'CACHE_TYPE': 'redis',
    'CACHE_DEFAULT_TIMEOUT': 86400,  # 24 saat
    'CACHE_KEY_PREFIX': 'exfin_data_',
    'CACHE_REDIS_URL': os.environ.get('REDIS_URL', 'redis://localhost:6379/1')
}

# Filter cache
FILTER_STATE_CACHE_CONFIG = {
    'CACHE_TYPE': 'redis',
    'CACHE_DEFAULT_TIMEOUT': 86400,
    'CACHE_KEY_PREFIX': 'exfin_filter_',
    'CACHE_REDIS_URL': os.environ.get('REDIS_URL', 'redis://localhost:6379/2')
}

# ==============================================================================
# ERP DATABASE CONNECTIONS (LOGO & NEBIM)
# ==============================================================================

# LOGO ERP Database Connections
LOGO_DATABASES = {
    'logo_firm001': {
        'ENGINE': 'mssql+pyodbc',
        'HOST': os.environ.get('LOGO_HOST', 'localhost'),
        'PORT': os.environ.get('LOGO_PORT', 1433),
        'DATABASE': 'TIGER',
        'USER': os.environ.get('LOGO_USER', 'sa'),
        'PASSWORD': os.environ.get('LOGO_PASSWORD', ''),
        'OPTIONS': {
            'driver': 'ODBC Driver 17 for SQL Server',
            'TrustServerCertificate': 'yes'
        }
    },
    'logo_firm002': {
        'ENGINE': 'mssql+pyodbc',
        'HOST': os.environ.get('LOGO_HOST_2', 'localhost'),
        'PORT': os.environ.get('LOGO_PORT_2', 1433),
        'DATABASE': 'TIGER_FIRM2',
        'USER': os.environ.get('LOGO_USER_2', 'sa'),
        'PASSWORD': os.environ.get('LOGO_PASSWORD_2', ''),
        'OPTIONS': {
            'driver': 'ODBC Driver 17 for SQL Server',
            'TrustServerCertificate': 'yes'
        }
    }
}

# NEBIM V3 Database Connections
NEBIM_DATABASES = {
    'nebim_store001': {
        'ENGINE': 'mssql+pyodbc',
        'HOST': os.environ.get('NEBIM_HOST', 'localhost'),
        'PORT': os.environ.get('NEBIM_PORT', 1433),
        'DATABASE': 'NEBIM_V3',
        'USER': os.environ.get('NEBIM_USER', 'nebim'),
        'PASSWORD': os.environ.get('NEBIM_PASSWORD', ''),
        'OPTIONS': {
            'driver': 'ODBC Driver 17 for SQL Server',
            'TrustServerCertificate': 'yes'
        }
    }
}

# ==============================================================================
# ROW LEVEL SECURITY (RLS) - Multi-Tenant Isolation
# ==============================================================================

# Enable Row Level Security
ROW_LEVEL_SECURITY_ENABLED = True

# RLS Filter function
def RLS_BASE_FILTERS(table_name):
    """
    Firma bazlı veri izolasyonu.
    Her kullanıcı sadece kendi firmasının verilerini görebilir.
    """
    from flask import g
    
    # Kullanıcının firma bilgisi (user metadata'dan)
    user_firm = g.user.firm_no if hasattr(g.user, 'firm_no') else None
    
    if not user_firm:
        return []
    
    # LOGO tabloları için filtre
    if 'LG_' in table_name:
        return [{'col': 'LOGICALREF', 'op': 'IN', 
                 'value': f"SELECT LOGICALREF FROM {table_name} WHERE FIRMNR = {user_firm}"}]
    
    # NEBIM tabloları için filtre
    if 'cdr' in table_name.lower():
        return [{'col': 'CompanyId', 'op': '==', 'value': user_firm}]
    
    return []

# ==============================================================================
# AUTHENTICATION & AUTHORIZATION
# ==============================================================================

# Flask-AppBuilder authentication type
AUTH_TYPE = AUTH_DB

# User registration (self-service)
AUTH_USER_REGISTRATION = False  # Production'da False

# Default user role
AUTH_ROLE_PUBLIC = 'Public'

# Admin email
ADMIN_EMAIL = os.environ.get('ADMIN_EMAIL', 'admin@exfin-insight.com')

# ==============================================================================
# FEATURE FLAGS
# ==============================================================================

FEATURE_FLAGS = {
    # SQL Lab Features
    'SQLLAB_BACKEND_PERSISTENCE': True,
    'ENABLE_TEMPLATE_PROCESSING': True,
    
    # Dashboard Features
    'DASHBOARD_NATIVE_FILTERS': True,
    'DASHBOARD_CROSS_FILTERS': True,
    'DASHBOARD_RBAC': True,
    
    # Advanced Features
    'ENABLE_PROXY_FIX': True,
    'THUMBNAILS': True,
    'TAGGING_SYSTEM': True,
    
    # AI Features (Custom)
    'EXFIN_AI_CHAT': True,
    'EXFIN_NL_TO_SQL': True,
}

# ==============================================================================
# SQL LAB CONFIGURATION
# ==============================================================================

# SQL Lab timeout
SQLLAB_TIMEOUT = 300  # 5 dakika

# SQL Lab async query execution
SQLLAB_ASYNC_TIME_LIMIT_SEC = 600  # 10 dakika

# SQL Lab max rows
SQL_MAX_ROW = 100000

# Allow CSV upload
SQLLAB_ALLOW_CSV_UPLOAD = True

# ==============================================================================
# SECURITY
# ==============================================================================

# Enable HTTPS redirect
ENABLE_PROXY_FIX = True

# CORS Configuration
ENABLE_CORS = True
CORS_OPTIONS = {
    'supports_credentials': True,
    'allow_headers': ['*'],
    'resources': ['*'],
    'origins': ['http://localhost:3000', 'http://localhost:8088']
}

# Session configuration
PERMANENT_SESSION_LIFETIME = timedelta(days=7)

# ==============================================================================
# EMAIL CONFIGURATION (For alerts)
# ==============================================================================

SMTP_HOST = os.environ.get('SMTP_HOST', 'smtp.gmail.com')
SMTP_STARTTLS = True
SMTP_SSL = False
SMTP_USER = os.environ.get('SMTP_USER', 'noreply@exfin-insight.com')
SMTP_PORT = int(os.environ.get('SMTP_PORT', 587))
SMTP_PASSWORD = os.environ.get('SMTP_PASSWORD', '')
SMTP_MAIL_FROM = os.environ.get('SMTP_MAIL_FROM', 'noreply@exfin-insight.com')

# ==============================================================================
# LOGO & NEBIM SPECIFIC CONFIGURATION
# ==============================================================================

# LOGO Firma ve Dönem parametreleri
LOGO_FIRM_PARAM = '{FirmNo}'
LOGO_PERIOD_PARAM = '{Period}'

# NEBIM Store parametresi
NEBIM_STORE_PARAM = '{StoreId}'

# Kanonik VIEW prefix
CANONICAL_VIEW_PREFIX = 'vw_exfin_'

# ==============================================================================
# CUSTOM EXFIN INSIGHT SETTINGS
# ==============================================================================

# AI Provider
AI_PROVIDER = os.environ.get('AI_PROVIDER', 'openai')  # openai | local_llm

# OpenAI Configuration
OPENAI_API_KEY = os.environ.get('OPENAI_API_KEY', '')
OPENAI_MODEL = os.environ.get('OPENAI_MODEL', 'gpt-4')
OPENAI_TEMPERATURE = float(os.environ.get('OPENAI_TEMPERATURE', 0.3))

# Local LLM Configuration
LOCAL_LLM_HOST = os.environ.get('LOCAL_LLM_HOST', 'localhost')
LOCAL_LLM_PORT = int(os.environ.get('LOCAL_LLM_PORT', 8000))
LOCAL_LLM_MODEL = os.environ.get('LOCAL_LLM_MODEL', 'llama-2-7b')

# Multi-language support
SUPPORTED_LANGUAGES = {
    'tr': 'Türkçe',
    'en': 'English',
    'ar': 'العربية',
    'ku-sorani': 'سۆرانی'
}

BABEL_DEFAULT_LOCALE = 'tr'
LANGUAGES = SUPPORTED_LANGUAGES

# ==============================================================================
# LOGGING
# ==============================================================================

# Log level
LOG_LEVEL = os.environ.get('LOG_LEVEL', 'INFO')

# Log format
LOG_FORMAT = '%(asctime)s:%(levelname)s:%(name)s:%(message)s'

# ==============================================================================
# PERFORMANCE TUNING
# ==============================================================================

# Query result limits
QUERY_RESULT_LIMIT = 100000

# Chart data limit
SAMPLES_ROW_LIMIT = 50000

# SQL query timeout
SQLLAB_QUERY_COST_ESTIMATE_TIMEOUT = 10

# Thumbnail size
THUMBNAIL_SELENIUM_USER_WAIT_TIME = 5

# ==============================================================================
# CUSTOM MIDDLEWARE
# ==============================================================================

# Custom middleware for EXFIN Insight
ADDITIONAL_MIDDLEWARE = []

# ==============================================================================
# WEBDRIVER CONFIGURATION (for thumbnails)
# ==============================================================================

WEBDRIVER_BASEURL = 'http://localhost:8088/'
WEBDRIVER_TYPE = 'chrome'
WEBDRIVER_OPTION_ARGS = [
    '--headless',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--disable-gpu'
]

# ==============================================================================
# ALERTS & REPORTS
# ==============================================================================

# Enable scheduled queries and alerts
SCHEDULED_QUERIES = {
    'ENABLE_SCHEDULED_QUERIES': True,
}

# Alert executor
ALERT_REPORTS_NOTIFICATION_DRY_RUN = False

# ==============================================================================
# CUSTOM EXFIN FUNCTIONS
# ==============================================================================

# Jinja template context for SQL Lab
JINJA_CONTEXT_ADDONS = {
    'firm_no': lambda: '001',  # Default firma
    'period': lambda: '2025',  # Default dönem
    'current_user_firm': lambda: getattr(g.user, 'firm_no', '001') if hasattr(g, 'user') else '001'
}

# SQL validators
SQL_VALIDATORS_BY_ENGINE = {
    'mssql': 'MssqlValidator',
    'postgresql': 'PostgreSQLValidator'
}

print("✅ EXFIN Insight Superset Configuration Loaded")
print(f"🔗 Cache: {CACHE_CONFIG['CACHE_REDIS_URL']}")
print(f"🤖 AI Provider: {AI_PROVIDER}")
print(f"🌍 Languages: {', '.join(SUPPORTED_LANGUAGES.keys())}")
