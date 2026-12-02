package com.priya.progressivedelivery.application;

import com.priya.progressivedelivery.common.ApplicationAlreadyExistsException;
import com.priya.progressivedelivery.common.ApplicationNotFoundException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ApplicationServiceTest {

    @Mock
    private ApplicationRepository applicationRepository;

    @InjectMocks
    private ApplicationService applicationService;

    @Test
    void registerPersistsApplicationAndReturnsResponse() {
        CreateApplicationRequest request =
                new CreateApplicationRequest("payments-api", "staging", "payments");

        when(applicationRepository.existsByNameAndNamespace("payments-api", "staging"))
                .thenReturn(false);
        when(applicationRepository.save(any(Application.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        ApplicationResponse response = applicationService.register(request);

        assertEquals("payments-api", response.name());
        assertEquals("staging", response.namespace());
        assertEquals("payments", response.targetDeployment());
        verify(applicationRepository).save(any(Application.class));
    }

    @Test
    void registerRejectsDuplicateNameInSameNamespace() {
        CreateApplicationRequest request =
                new CreateApplicationRequest("payments-api", "staging", "payments");

        when(applicationRepository.existsByNameAndNamespace("payments-api", "staging"))
                .thenReturn(true);

        assertThrows(
                ApplicationAlreadyExistsException.class,
                () -> applicationService.register(request)
        );
        verify(applicationRepository, never()).save(any(Application.class));
    }

    @Test
    void findByIdThrowsWhenApplicationDoesNotExist() {
        UUID id = UUID.randomUUID();
        when(applicationRepository.findById(id)).thenReturn(Optional.empty());

        assertThrows(ApplicationNotFoundException.class, () -> applicationService.findById(id));
    }
}
